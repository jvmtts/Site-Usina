import { publicCatalog } from '../catalog/service.mjs'
import { storage } from '../catalog/settings.mjs'
import { quoteCorreios } from './correios.mjs'
import { readJson, ShopError } from './validation.mjs'

const itemId = /^[a-z0-9_-]{1,96}$/i
const responseHeaders = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }

function parcelFor(data, name) {
  const { weightKg } = data ?? {}
  const [lengthCm, widthCm, heightCm] = [data?.lengthCm, data?.widthCm, data?.heightCm]
    .map(value => Number.isFinite(value) && value > 0 ? Math.ceil(value) : NaN)
    .sort((left, right) => right - left)
  if (!Number.isFinite(weightKg) || weightKg <= 0 || weightKg > 30 ||
      ![[lengthCm, 13], [widthCm, 8], [heightCm, 1]].every(([size, min]) => Number.isInteger(size) && size >= min && size <= 100) ||
      lengthCm + widthCm + heightCm > 200) {
    throw new ShopError(422, 'Frete indisponível para ' + name + '.')
  }
  return { weightKg, lengthCm, widthCm, heightCm }
}

export async function handleShipping(request, env = process.env, quote = quoteCorreios,
  loadCatalog = () => publicCatalog(storage(env))) {
  try {
    if (request.method !== 'POST') {
      return new Response(null, { status: 405, headers: { ...responseHeaders, Allow: 'POST' } })
    }
    if (request.headers.get('origin') !== new URL(request.url).origin) {
      throw new ShopError(403, 'Abra o carrinho da Usina para consultar o frete.')
    }
    const { postalCode, lines } = await readJson(request)
    if (typeof postalCode !== 'string' || !/^\d{5}-?\d{3}$/.test(postalCode)) {
      throw new ShopError(400, 'Digite um CEP com 8 números.')
    }
    if (!Array.isArray(lines) || !lines.length || lines.length > 40) {
      throw new ShopError(400, 'Confira os itens do carrinho para calcular o frete.')
    }

    const items = new Set()
    for (const line of lines) {
      if (!line || typeof line.productId !== 'string' || !itemId.test(line.productId) ||
          !(line.optionId === null || (typeof line.optionId === 'string' && itemId.test(line.optionId))) ||
          !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 99) {
        throw new ShopError(400, 'Confira os itens do carrinho para calcular o frete.')
      }
      const itemKey = line.productId + '/' + (line.optionId ?? '')
      if (items.has(itemKey)) throw new ShopError(400, 'O carrinho contém um item repetido.')
      items.add(itemKey)
    }

    const catalog = await loadCatalog()
    if (!catalog) throw new ShopError(503, 'O catálogo está temporariamente indisponível. Tente novamente.')
    const overrides = JSON.parse(env.LOJA_FRETE_EMBALAGENS || '{}')
    const products = new Map(catalog.products.map(product => [String(product.id), product]))
    for (const product of catalog.products) {
      for (const alias of product.aliases ?? []) {
        if (!products.has(alias)) products.set(alias, product)
      }
    }
    const parcels = new Map()
    let volumes = 0
    let reference = false
    for (const line of lines) {
      const product = products.get(line.productId)
      const option = product?.opcoesEstoque?.find(item => item.id === line.optionId)
      if (!product?.disponivel || (line.optionId === null ? product.opcoesEstoque?.length : !option)) {
        throw new ShopError(422, 'Um item do carrinho está indisponível. Confira os itens para calcular o frete.')
      }
      const profileKey = String(product.id) + '/' + (line.optionId ?? '')
      const data = overrides?.[profileKey] ?? (option ? option.embalagem : product.embalagem)
      const label = option ? product.nome + ' (' + option.label + ')' : product.nome
      const parcel = parcelFor(data, label)
      reference ||= Boolean(data.reference)
      const key = JSON.stringify(parcel)
      const quantity = (parcels.get(key)?.quantity ?? 0) + line.quantity
      parcels.set(key, { parcel, quantity })
      volumes += line.quantity
    }
    if (parcels.size > 6) throw new ShopError(422, 'O frete está indisponível para esta combinação de volumes.')

    const cep = postalCode.replace('-', '')
    const quotes = await Promise.all(Array.from(parcels.values(), async ({ parcel, quantity }) =>
      (await quote(cep, parcel)).map(option => ({ ...option, amountCents: option.amountCents * quantity }))))
    const options = quotes[0].flatMap(option => {
      let { amountCents, businessDays } = option
      for (const other of quotes.slice(1)) {
        const sameService = other.find(item => item.service === option.service)
        if (!sameService) return []
        amountCents += sameService.amountCents
        businessDays = Math.max(businessDays, sameService.businessDays)
      }
      return [{ service: option.service, amountCents, businessDays }]
    })
    if (!options.length) throw new ShopError(422, 'Nenhuma opção dos Correios disponível para este endereço e pacote.')
    return Response.json({ postalCode: cep, volumes, options, ...(reference && { reference }) }, { headers: responseHeaders })
  } catch (error) {
    const status = error instanceof ShopError ? error.status : 503
    const message = error instanceof ShopError ? error.message : 'Os Correios estão indisponíveis no momento. Tente novamente.'
    return Response.json({ error: message }, { status, headers: responseHeaders })
  }
}
