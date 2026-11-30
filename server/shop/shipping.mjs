import { quoteCorreios } from './correios.mjs'
import { readJson, ShopError } from './validation.mjs'

const itemId = /^[a-z0-9_-]{1,96}$/i
const responseHeaders = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }

function parcelFor(profiles, key) {
  const { weightKg, lengthCm, widthCm, heightCm } = profiles?.[key] ?? {}
  if (!Number.isFinite(weightKg) || weightKg <= 0 || weightKg > 30 ||
      ![[lengthCm, 13], [widthCm, 8], [heightCm, 1]].every(([size, min]) => Number.isInteger(size) && size >= min && size <= 100) ||
      lengthCm + widthCm + heightCm > 200) {
    throw new ShopError(422, 'O frete de um dos itens precisa ser confirmado pela Usina.')
  }
  return { weightKg, lengthCm, widthCm, heightCm }
}

export async function handleShipping(request, env = process.env, quote = quoteCorreios) {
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

    const profiles = JSON.parse(env.LOJA_FRETE_EMBALAGENS || '{}')
    const parcels = new Map()
    const items = new Set()
    let volumes = 0
    for (const line of lines) {
      if (!line || typeof line.productId !== 'string' || !itemId.test(line.productId) ||
          !(line.optionId === null || (typeof line.optionId === 'string' && itemId.test(line.optionId))) ||
          !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 99) {
        throw new ShopError(400, 'Confira os itens do carrinho para calcular o frete.')
      }
      const itemKey = line.productId + '/' + (line.optionId ?? '')
      if (items.has(itemKey)) throw new ShopError(400, 'O carrinho contém um item repetido.')
      items.add(itemKey)
      const parcel = parcelFor(profiles, itemKey)
      const key = JSON.stringify(parcel)
      const quantity = (parcels.get(key)?.quantity ?? 0) + line.quantity
      parcels.set(key, { parcel, quantity })
      volumes += line.quantity
    }
    if (parcels.size > 6) throw new ShopError(422, 'A Usina precisa confirmar o frete deste carrinho.')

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
    return Response.json({ postalCode: cep, volumes, options }, { headers: responseHeaders })
  } catch (error) {
    const status = error instanceof ShopError ? error.status : 503
    const message = error instanceof ShopError ? error.message : 'Os Correios estão indisponíveis no momento. Tente novamente.'
    return Response.json({ error: message }, { status, headers: responseHeaders })
  }
}
