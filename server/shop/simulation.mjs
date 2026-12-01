import { catalogPriceCents } from '../../src/shop/cart-price.mjs'
import { publicCatalog } from '../catalog/service.mjs'
import { storage } from '../catalog/settings.mjs'
import { handleShipping } from './shipping.mjs'
import { ShopError } from './validation.mjs'

const orderPrefix = 'TESTE-'
const unavailable = () => new ShopError(503, 'A simulação está indisponível. Tente novamente.')
const reviewChanged = () => new ShopError(409, 'O carrinho, o endereço ou os valores mudaram. Atualize a revisão e tente novamente.')

export function canSimulatePayment(user, env) {
  const email = env.LOJA_PEDIDO_TESTE_EMAIL?.trim().toLowerCase()
  return Boolean(email && user?.email_confirmed_at && user.email?.toLowerCase() === email &&
    /^[A-Za-z0-9_-]{43,128}$/.test(env.LOJA_PEDIDO_TESTE_TOKEN ?? ''))
}

function sortedCart(lines) {
  return lines.map(({ product_id, option_id, quantity }) => product_id + '/' + option_id + '/' + quantity).sort().join(',')
}

export async function simulatePayment(client, command, location, env, loadCatalog = () => publicCatalog(storage(env)), quote) {
  const existing = await client.from('shop_orders').select('reference').eq('id', command.orderId).maybeSingle()
  if (existing.error) throw unavailable()
  const reference = orderPrefix + command.orderId.toUpperCase()
  if (existing.data?.reference === reference) return { ok: true, reference }

  const [cart, address, catalog] = await Promise.all([
    client.from('shop_cart').select('product_id,option_id,quantity').limit(41),
    client.from('shop_addresses').select('postal_code').eq('id', command.addressId).maybeSingle(),
    loadCatalog(),
  ])
  if (cart.error || address.error || !catalog) throw unavailable()
  if (address.data?.postal_code !== command.postalCode || sortedCart(cart.data) !== sortedCart(command.lines)) throw reviewChanged()

  let subtotal = 0
  for (const line of cart.data) {
    const product = catalog.products.find(item => String(item.id) === line.product_id)
      ?? catalog.products.find(item => item.aliases?.includes(line.product_id))
    const option = product?.opcoesEstoque?.find(item => item.id === line.option_id)
    if (!product?.disponivel || (line.option_id ? !option : product.opcoesEstoque?.length)) throw reviewChanged()
    const cents = catalogPriceCents(option ? option.price : product.preco)
    if (cents === null) throw reviewChanged()
    subtotal += cents * line.quantity
  }
  if (subtotal !== command.subtotal) throw reviewChanged()

  const shippingRequest = new Request(new URL('/api/frete', location), {
    method: 'POST',
    headers: { Origin: location.origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      postalCode: command.postalCode,
      lines: cart.data.map(({ product_id, option_id, quantity }) => ({ productId: product_id, optionId: option_id || null, quantity })),
    }),
  })
  const shipping = await handleShipping(shippingRequest, env, quote, () => catalog)
  const values = await shipping.json()
  if (!shipping.ok) throw new ShopError(shipping.status, values.error)
  const option = values.options.find(item => item.service === command.service)
  if (option?.amountCents !== command.freight) throw reviewChanged()
  const { data, error } = await client.rpc('shop_save_test_order', {
    p_order: command.orderId, p_total: subtotal + option.amountCents, p_token: env.LOJA_PEDIDO_TESTE_TOKEN,
  })
  if (error || data !== reference) throw unavailable()
  return { ok: true, reference }
}
