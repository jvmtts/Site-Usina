import { resolveCartItem } from '../../src/shop/cart-availability.mjs'
import { publicCatalog } from '../catalog/service.mjs'
import { storage } from '../catalog/settings.mjs'
import { applyCoupon } from './coupon.mjs'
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

// Database refusals of a coupon carry the message for the customer.
export function couponFailure(error) {
  if (error?.code === 'PT422') throw new ShopError(422, error.message)
  if (error?.code === 'PT429') throw new ShopError(429, 'Muitas tentativas. Tente de novo em alguns minutos.')
}

// Coupon rules and limits live in the database; an unknown or inactive code comes back as null.
async function findCoupon(client, code, cpf) {
  const { data, error } = await client.rpc('shop_find_coupon', { p_code: code, p_cpf: cpf })
  couponFailure(error)
  if (error) throw unavailable()
  if (data === null) throw new ShopError(422, 'Cupom não encontrado.')
  return data
}

const noDiscount = { lineDiscounts: {}, productsDiscountCents: 0, freightDiscountCents: 0, discountCents: 0 }
const lineKey = line => line.product_id + '/' + line.option_id

function discountFor(coupon, lines, freightCents) {
  if (!coupon) return noDiscount
  const applied = applyCoupon(coupon, lines.map(line => ({
    key: lineKey(line), productId: line.product_id, unitCents: line.cents, quantity: line.quantity,
  })), freightCents)
  if (applied.refusal) throw new ShopError(422, applied.refusal)
  return applied
}

// Freight of the chosen service, quoted by the same code as /api/frete.
async function freightOption(lines, postalCode, service, location, env, quote, catalog) {
  const shippingRequest = new Request(new URL('/api/frete', location), {
    method: 'POST',
    headers: { Origin: location.origin, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      postalCode,
      lines: lines.map(({ product_id, option_id, quantity }) => ({ productId: product_id, optionId: option_id || null, quantity })),
    }),
  })
  const shipping = await handleShipping(shippingRequest, env, quote, () => catalog)
  const values = await shipping.json()
  if (!shipping.ok) throw new ShopError(shipping.status, values.error)
  return values.options.find(item => item.service === service)
}

// Cart preview: the discount over the lines on screen, priced from the catalog (lines that cannot be bought are left
// out). Without a chosen shipping the freight is 0, so freightDiscountCents is 0 until the customer picks one.
export async function previewCoupon(client, command, location, env, loadCatalog = () => publicCatalog(storage(env)), quote) {
  const coupon = await findCoupon(client, command.code, command.cpf)
  const catalog = await loadCatalog()
  if (!catalog) throw unavailable()
  const lines = command.lines.flatMap(line => {
    const item = purchasable(catalog, line)
    return item ? [{ ...line, ...item }] : []
  })
  if (!lines.length) throw reviewChanged()
  const option = command.service && await freightOption(lines, command.postalCode, command.service, location, env, quote, catalog)
  if (command.service && !option) throw reviewChanged()
  const { discountCents, productsDiscountCents, freightDiscountCents, lineDiscounts } = discountFor(coupon, lines, option?.amountCents ?? 0)
  return { code: coupon.code, discountCents, productsDiscountCents, freightDiscountCents, lineDiscounts }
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
  const wanted = new Set(command.lines.map(lineKey))
  const lines = cart.data.flatMap(line => {
    const item = wanted.has(lineKey(line)) && purchasable(catalog, line)
    return item ? [{ ...line, ...item }] : []
  })
  if (!lines.length || address.data?.postal_code !== command.postalCode || sortedCart(lines) !== sortedCart(command.lines)) throw reviewChanged()

  const subtotal = lines.reduce((total, line) => total + line.cents * line.quantity, 0)
  if (subtotal !== command.subtotal) throw reviewChanged()

  const option = await freightOption(lines, command.postalCode, command.service, location, env, quote, catalog)
  if (option?.amountCents !== command.freight) throw reviewChanged()
  // The server recomputes the discount; the browser's value is only compared, like subtotal and freight.
  const coupon = command.couponCode ? await findCoupon(client, command.couponCode, command.cpf) : null
  const discount = discountFor(coupon, lines, option.amountCents)
  if (discount.discountCents !== command.discount) throw reviewChanged()
  const { postal_code, ...place } = address.data
  const details = {
    customerName: customerName(user, address.data),
    customerEmail: user?.email ?? null,
    customerCpf: command.cpf,
    // Kept with the delivery address, so the Portal shows it without a schema change.
    shippingAddress: { ...place, postalCode: postal_code, phone: command.phone },
    shippingService: option.service,
    freightCents: option.amountCents,
    couponCode: coupon?.code ?? null,
    discountCents: discount.productsDiscountCents,
    freightDiscountCents: discount.freightDiscountCents,
    items: lines.map(line => {
      const erpId = catalog.erpIds?.[line.option_id] ?? catalog.erpIds?.[line.product_id]
      return {
        productId: line.product_id, optionId: line.option_id || null, name: line.product.nome,
        option: line.option?.label ?? null, sku: line.option?.sku ?? line.product.sku ?? null, quantity: line.quantity, unitCents: line.cents,
        discountCents: discount.lineDiscounts[lineKey(line)] ?? 0,
        ...(erpId && { erpId }),
      }
    }),
  }
  return { total: subtotal + option.amountCents - discount.discountCents, details }
}
