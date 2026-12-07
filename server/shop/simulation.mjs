import { resolveCartItem } from '../../src/shop/cart-availability.mjs'
import { publicCatalog } from '../catalog/service.mjs'
import { storage } from '../catalog/settings.mjs'
import { handleShipping } from './shipping.mjs'
import { ShopError } from './validation.mjs'

const orderPrefix = 'TESTE-'
const unavailable = () => new ShopError(503, 'Não foi possível criar o pedido agora. Tente novamente.')
const reviewChanged = () => new ShopError(409, 'O carrinho, o endereço ou os valores mudaram. Atualize a revisão e tente novamente.')

export function canSimulatePayment(user, env) {
  const email = env.LOJA_PEDIDO_TESTE_EMAIL?.trim().toLowerCase()
  return Boolean(email && user?.email_confirmed_at && user.email?.toLowerCase() === email &&
    /^[A-Za-z0-9_-]{43,128}$/.test(env.LOJA_PEDIDO_TESTE_TOKEN ?? ''))
}

function sortedCart(lines) {
  return lines.map(({ product_id, option_id, quantity }) => product_id + '/' + option_id + '/' + quantity).sort().join(',')
}

function purchasable(catalog, line) {
  const { product, option, cents, availableQuantity } = resolveCartItem(catalog.products, line.product_id, line.option_id || null)
  if (cents === null || (availableQuantity !== undefined && line.quantity > availableQuantity)) return null
  return { product, option, cents }
}

function customerName(user, address) {
  const meta = user?.user_metadata ?? {}
  const name = [meta.full_name, meta.name, address.recipient].find(value => typeof value === 'string' && value.trim())
  return name.trim().slice(0, 120)
}

export async function simulatePayment(client, command, location, env, loadCatalog, quote, user) {
  const existing = await client.from('shop_orders').select('reference').eq('id', command.orderId).maybeSingle()
  if (existing.error) throw unavailable()
  const reference = orderPrefix + command.orderId.toUpperCase()
  if (existing.data?.reference === reference) return { ok: true, reference }

  const { total, details } = await prepareOrder(client, command, location, env, loadCatalog, quote, user)
  const { data, error } = await client.rpc('shop_save_test_order', {
    p_order: command.orderId, p_total: total, p_token: env.LOJA_PEDIDO_TESTE_TOKEN, p_details: details,
  })
  if (error || data !== reference) throw unavailable()
  return { ok: true, reference }
}

// Re-reads cart, address, catalog and freight on the server so the order never trusts prices sent by the browser.
export async function prepareOrder(client, command, location, env, loadCatalog = () => publicCatalog(storage(env)), quote, user) {
  const [cart, address, catalog] = await Promise.all([
    client.from('shop_cart').select('product_id,option_id,quantity').limit(41),
    client.from('shop_addresses').select('recipient,postal_code,street,number,complement,district,city,state')
      .eq('id', command.addressId).maybeSingle(),
    loadCatalog(),
  ])
  if (cart.error || address.error || !catalog) throw unavailable()
  if (cart.data.length > 40) throw reviewChanged()
  // Only the lines the customer is checking out ("Comprar agora" sends just one) and that can be bought now enter
  // the order; the rest, sold-out lines included, stay saved in the cart.
  const wanted = new Set(command.lines.map(line => line.product_id + '/' + line.option_id))
  const lines = cart.data.flatMap(line => {
    const item = wanted.has(line.product_id + '/' + line.option_id) && purchasable(catalog, line)
    return item ? [{ ...line, ...item }] : []
  })
  if (!lines.length || address.data?.postal_code !== command.postalCode || sortedCart(lines) !== sortedCart(command.lines)) throw reviewChanged()

  const subtotal = lines.reduce((total, line) => total + line.cents * line.quantity, 0)
  if (subtotal !== command.subtotal) throw reviewChanged()

  const shippingRequest = new Request(new URL('/api/frete', location), {
    method: 'POST',
    headers: { Origin: location.origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      postalCode: command.postalCode,
      lines: lines.map(({ product_id, option_id, quantity }) => ({ productId: product_id, optionId: option_id || null, quantity })),
    }),
  })
  const shipping = await handleShipping(shippingRequest, env, quote, () => catalog)
  const values = await shipping.json()
  if (!shipping.ok) throw new ShopError(shipping.status, values.error)
  const option = values.options.find(item => item.service === command.service)
  if (option?.amountCents !== command.freight) throw reviewChanged()
  const { postal_code, ...place } = address.data
  const details = {
    customerName: customerName(user, address.data),
    customerEmail: user?.email ?? null,
    customerCpf: command.cpf,
    // Kept with the delivery address, so the Portal shows it without a schema change.
    shippingAddress: { ...place, postalCode: postal_code, phone: command.phone },
    shippingService: option.service,
    freightCents: option.amountCents,
    items: lines.map(line => {
      const erpId = catalog.erpIds?.[line.option_id] ?? catalog.erpIds?.[line.product_id]
      return {
        productId: line.product_id, optionId: line.option_id || null, name: line.product.nome,
        option: line.option?.label ?? null, sku: line.option?.sku ?? line.product.sku ?? null, quantity: line.quantity, unitCents: line.cents,
        ...(erpId && { erpId }),
      }
    }),
  }
  return { total: subtotal + option.amountCents, details }
}
