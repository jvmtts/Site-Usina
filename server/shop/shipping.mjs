import { publicCatalog } from '../catalog/service.mjs'
import { resolveCartItem } from '../../src/shop/cart-availability.mjs'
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

// Boxes the team ships carts in: { lengthCm, widthCm, heightCm, weightKg (empty box) }.
// shortcut: no real boxes yet, so every cart box is estimated; add the team's boxes here when they send the sizes.
export const shippingBoxes = []
const volumeOf = parcel => parcel.lengthCm * parcel.widthCm * parcel.heightCm
const sortedSides = parcel => [parcel.lengthCm, parcel.widthCm, parcel.heightCm].sort((left, right) => right - left)
const grams = kg => Math.round(kg * 1000) / 1000

// One parcel for a group of units: the smallest real box that holds them, else a box stacked on the
// footprint of the largest unit. Undefined when the group breaks the Correios limits.
function boxFor(units, boxes) {
  if (units.length === 1) return units[0]
  const weightKg = units.reduce((total, unit) => total + unit.weightKg, 0)
  const volume = Math.round(units.reduce((total, unit) => total + volumeOf(unit), 0) * 1.1) // room to pack
  const largest = [0, 1, 2].map(side => Math.max(...units.map(unit => sortedSides(unit)[side])))
  const real = boxes.map(box => ({ ...box, sides: sortedSides(box) }))
    .filter(box => box.sides.every((side, index) => side >= largest[index]) && volumeOf(box) >= volume &&
      weightKg + (box.weightKg ?? 0) <= 30)
    .sort((left, right) => volumeOf(left) - volumeOf(right))[0]
  const [lengthCm, widthCm, heightCm] = real?.sides ??
    sortedSides({ lengthCm: largest[0], widthCm: largest[1], heightCm: Math.max(largest[2], Math.ceil(volume / (largest[0] * largest[1]))) })
  const parcel = { weightKg: grams(weightKg + (real?.weightKg ?? 0)), lengthCm, widthCm, heightCm }
  return parcel.weightKg <= 30 && lengthCm <= 100 && lengthCm + widthCm + heightCm <= 200 ? parcel : undefined
}

// A cart ships together: pack its units into as few parcels as fit, largest units first.
export function packCart(units, boxes = shippingBoxes) {
  const groups = []
  for (const unit of [...units].sort((left, right) => volumeOf(right) - volumeOf(left))) {
    const group = groups.find(members => boxFor([...members, unit], boxes))
    if (group) group.push(unit)
    else groups.push([unit])
  }
  return groups.map(members => boxFor(members, boxes))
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
    const units = []
    let reference = false
    for (const line of lines) {
      const { product, option, inStock, availableQuantity } = resolveCartItem(catalog.products, line.productId, line.optionId)
      if (!inStock || (availableQuantity !== undefined && line.quantity > availableQuantity)) {
        throw new ShopError(422, 'Um item do carrinho está indisponível. Confira os itens para calcular o frete.')
      }
      const profileKey = String(product.id) + '/' + (option?.id ?? '')
      const data = overrides?.[profileKey] ?? (option ? option.embalagem : product.embalagem)
      const label = option ? product.nome + ' (' + option.label + ')' : product.nome
      const parcel = parcelFor(data, label)
      reference ||= Boolean(data.reference)
      for (let unit = 0; unit < line.quantity; unit++) units.push(parcel)
    }
    if (units.length > 200) throw new ShopError(422, 'Para esta quantidade de itens, fale com a Usina para combinar o frete.')
    const packed = packCart(units)
    const volumes = packed.length
    // Identical boxes are quoted once and multiplied.
    const parcels = new Map()
    for (const parcel of packed) {
      const key = JSON.stringify(parcel)
      parcels.set(key, { parcel, quantity: (parcels.get(key)?.quantity ?? 0) + 1 })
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
