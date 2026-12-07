import { createHmac, timingSafeEqual } from 'node:crypto'
import { liveStock, refreshCatalogAfterSale, registerSale } from './erp.mjs'
import { canSimulatePayment, prepareOrder } from './simulation.mjs'
import { ShopError } from './validation.mjs'

const api = 'https://api.mercadopago.com'
const token = /^[A-Za-z0-9_-]{43,128}$/
const unavailable = () => new ShopError(503, 'O pagamento está indisponível no momento. Tente novamente.')

function mercadoPagoReady(env) {
  return /^(APP_USR|TEST)-[\w-]{20,}$/.test(env.MERCADO_PAGO_ACCESS_TOKEN ?? '') &&
    /^[\w-]{16,256}$/.test(env.MERCADO_PAGO_WEBHOOK_SECRET ?? '') && token.test(env.LOJA_CHECKOUT_TOKEN ?? '')
}

// While MERCADO_PAGO_LIVE is off, only the test account sees the button, so a visitor never pays with test credentials.
export function canPay(user, env) {
  return Boolean(user && mercadoPagoReady(env) && (env.MERCADO_PAGO_LIVE === 'true' || canSimulatePayment(user, env)))
}

async function mercadoPago(path, env, init = {}) {
  let response
  try {
    response = await fetch(api + path, {
      ...init,
      headers: { Authorization: 'Bearer ' + env.MERCADO_PAGO_ACCESS_TOKEN, 'Content-Type': 'application/json', ...init.headers },
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    })
  } catch {
    throw unavailable()
  }
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) throw unavailable()
  return data
}

export async function startCheckout(client, command, location, env, loadCatalog, quote, user, stockFor = liveStock) {
  if (!canPay(user, env)) throw new ShopError(403, 'O pagamento online ainda não está disponível.')
  const { total, details } = await prepareOrder(client, command, location, env, loadCatalog, quote, user)
  if (details.items.some(item => !item.erpId)) {
    // Only happens with a catalog collected before the Conta Azul links existed; the next sync fixes it.
    console.error('Item sem vínculo com o Conta Azul no checkout', details.items.filter(item => !item.erpId).map(item => item.productId))
    throw new ShopError(409, 'Um item ainda não está liberado para compra online. Tente de novo em alguns minutos.')
  }
  const wanted = new Map()
  for (const item of details.items) wanted.set(item.erpId, (wanted.get(item.erpId) ?? 0) + item.quantity)
  const stock = await stockFor([...wanted].map(([erpId, quantity]) => ({ erpId, quantity })), env)
  const { data: reference, error } = await client.rpc('shop_create_order', {
    p_order: command.orderId, p_total: total, p_token: env.LOJA_CHECKOUT_TOKEN, p_details: details,
    p_stock: stock.map(line => ({ erp_id: line.erpId, quantity: line.quantity, available: line.available })),
  })
  if (error?.code === 'PT409') {
    throw new ShopError(409, 'Um item do carrinho acabou de esgotar. Atualize o carrinho para ver o que ainda está disponível.')
  }
  if (error || typeof reference !== 'string') throw unavailable()

  const back = location.origin + '/conta/pedidos?pedido=' + encodeURIComponent(reference)
  const [firstName, ...lastName] = details.customerName.split(/\s+/)
  const money = cents => (cents / 100).toFixed(2)
  // Checkout Pro through the Orders API, which replaces the Preferences API.
  const order = await mercadoPago('/v1/orders', env, {
    method: 'POST',
    headers: { 'X-Idempotency-Key': command.orderId + '-' + total, accept: 'application/json' },
    body: JSON.stringify({
      type: 'online',
      processing_mode: 'manual',
      external_reference: command.orderId,
      total_amount: money(total),
      // Matches the 35-minute stock hold, so nobody pays for a unit that was already released.
      expiration_time: 'PT30M',
      items: [
        ...details.items.map(item => ({
          title: item.option ? item.name + ' - ' + item.option : item.name,
          quantity: item.quantity, unit_price: money(item.unitCents),
        })),
        { title: 'Frete ' + details.shippingService, quantity: 1, unit_price: money(details.freightCents) },
      ],
      payer: {
        email: details.customerEmail, first_name: firstName, last_name: lastName.join(' ') || undefined,
        identification: { type: 'CPF', number: details.customerCpf },
      },
      config: { online: { success_url: back, pending_url: back, failure_url: back, auto_return: 'approved' } },
    }),
  })
  const redirectTo = order.checkout_url
  if (typeof redirectTo !== 'string' || !redirectTo.startsWith('https://') || !mpOrderId.test(String(order.id))) throw unavailable()
  // Keeping the Mercado Pago id lets the site check the payment itself when a notification never arrives.
  const attached = await store('shop_attach_payment', { p_order: command.orderId, p_payment_id: String(order.id) }, env)
  if (!attached.ok) throw unavailable()
  return { ok: true, reference, redirectTo }
}

const mpOrderId = /^ORD[A-Z0-9]{8,60}$/

function store(name, args, env) {
  return fetch(new URL('/rest/v1/rpc/' + name, env.LOJA_SUPABASE_URL), {
    method: 'POST',
    headers: { apikey: env.LOJA_SUPABASE_PUBLISHABLE_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_token: env.LOJA_CHECKOUT_TOKEN, ...args }),
    redirect: 'error',
    signal: AbortSignal.timeout(8_000),
  })
}

// Re-reads the order from Mercado Pago and records the outcome; used by the webhook and when the customer returns.
export async function syncPayment(mpId, env, saleFor = registerSale) {
  const payment = await mercadoPago('/v1/orders/' + mpId, env)
  const status = settledStatus(payment)
  const orderId = String(payment.external_reference ?? '')
  if (!status) {
    console.info('Pagamento ainda sem conclusão', { mpId, status: payment.status, detail: payment.status_detail })
    return null
  }
  if (!/^[0-9a-f-]{36}$/.test(orderId) || payment.currency !== 'BRL') return null
  if (env.MERCADO_PAGO_LIVE === 'true' && String(payment.id).startsWith('ORDTST')) return null

  const response = await store('shop_settle_order', {
    p_order: orderId, p_payment_id: String(payment.id), p_status: status,
    p_amount_cents: Math.round(Number(payment.total_paid_amount) * 100),
  }, env)
  // A 4xx means the order is unknown or the amount differs: retrying will not fix it, so it is logged for the team.
  if (!response.ok) console.error('Pagamento não conciliado', { mpId, orderId, status: response.status })
  if (response.status >= 500) throw unavailable()
  if (!response.ok) return null
  const current = await response.json().catch(() => null)
  if (status === 'paid' && current !== 'pending' && current !== 'cancelled') {
    const method = payment.transactions?.payments?.[0]?.payment_method?.id
    await registerPaid(orderId, method === 'pix' ? 'pix' : 'card', env, saleFor)
  }
  return status
}

// Creates the approved sale in Conta Azul once per paid order; failures are saved on the order and retried later.
export async function registerPaid(orderId, method, env, saleFor = registerSale) {
  const claim = await store('shop_claim_erp', { p_order: orderId }, env)
  const order = claim.ok ? await claim.json().catch(() => null) : null
  if (!order) return
  let sale = null
  let failure = null
  try {
    sale = await saleFor({ ...order, payment_method: method }, env)
  } catch (error) {
    failure = error instanceof Error ? error.message : 'Falha ao registrar a venda.'
    console.error('Venda não registrada no Conta Azul', { orderId, failure })
  }
  await store('shop_finish_erp', {
    p_order: orderId, p_sale_id: sale?.id ?? null, p_sale_number: sale?.numero ?? null, p_error: failure,
  }, env)
  if (sale && saleFor === registerSale) refreshCatalogAfterSale(env)
}

// Scheduled safety net: settles payments and retries Conta Azul sales even if the customer never returns.
export async function reconcileAll(env = process.env, saleFor) {
  if (!mercadoPagoReady(env)) return 0
  const response = await store('shop_checkout_housekeeping', {}, env)
  if (!response.ok) throw new Error('Conferência de pagamentos indisponível (HTTP ' + response.status + ').')
  const rows = await response.json()
  let checked = 0
  for (const { payment_id: mpId } of rows) {
    if (!mpOrderId.test(mpId ?? '')) continue
    await syncPayment(mpId, env, saleFor).catch(error => console.error('Conferência agendada falhou', { mpId, error: String(error) }))
    checked++
  }
  return checked
}

// Customers coming back from Mercado Pago see the real status even if the notification was lost, and paid orders
// still missing their Conta Azul sale get another try.
export async function reconcilePending(client, env, saleFor) {
  if (!mercadoPagoReady(env)) return
  const { data, error } = await client.from('shop_orders').select('payment_id')
    .like('payment_id', 'ORD%').is('erp_sale_id', null).neq('status', 'cancelled')
    .order('created_at', { ascending: false }).limit(3)
  if (error) return
  await Promise.all(data.filter(row => mpOrderId.test(row.payment_id))
    .map(row => syncPayment(row.payment_id, env, saleFor).catch(() => null)))
}

export function validSignature(request, dataId, secret) {
  const parts = Object.fromEntries((request.headers.get('x-signature') ?? '').split(',').map(part => {
    const [key, ...value] = part.split('=')
    return [key.trim(), value.join('=').trim()]
  }))
  const requestId = request.headers.get('x-request-id')
  if (!parts.ts || !/^[a-f0-9]{64}$/.test(parts.v1 ?? '')) return false
  const manifest = (dataId ? 'id:' + dataId + ';' : '') + (requestId ? 'request-id:' + requestId + ';' : '') + 'ts:' + parts.ts + ';'
  const expected = createHmac('sha256', secret).update(manifest).digest()
  return timingSafeEqual(expected, Buffer.from(parts.v1, 'hex'))
}

function settledStatus(order) {
  if (order.status === 'processed' && order.status_detail === 'accredited') return 'paid'
  // In Checkout Pro a "failed" order is one refused card: the buyer can still pay with another one until it expires.
  if (order.status === 'canceled' || order.status === 'expired' || order.status_detail === 'expired') return 'cancelled'
  // Money back to the buyer (refund, or a chargeback lost): the order must not ship.
  if (order.status === 'refunded' || (order.status === 'charged_back' && order.status_detail === 'reimbursed')) return 'refunded'
  if (order.status === 'charged_back') console.warn('Pagamento contestado pelo comprador', { id: order.id, detail: order.status_detail })
  return null
}

export async function handleMercadoPagoWebhook(request, env = process.env) {
  const reply = (status = 200) => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } })
  if (request.method !== 'POST') return reply(405)
  if (!mercadoPagoReady(env)) return reply(503)
  const url = new URL(request.url)
  const type = url.searchParams.get('type') ?? url.searchParams.get('topic')
  const dataId = url.searchParams.get('data.id') ?? ''
  // The docs sign alphanumeric ids in lowercase; the original case is also accepted (both need the secret).
  // The API lookup keeps the original case.
  const secret = env.MERCADO_PAGO_WEBHOOK_SECRET
  if (!validSignature(request, dataId.toLowerCase(), secret) && !validSignature(request, dataId, secret)) {
    console.warn('Aviso do Mercado Pago com assinatura inválida', { type, dataId })
    return reply(401)
  }
  console.info('Aviso do Mercado Pago', { type, dataId })
  const id = dataId.toUpperCase()
  if (type !== 'order' || !mpOrderId.test(id)) return reply()

  try {
    // The notification only says "something changed": the order itself is always re-read from Mercado Pago.
    await syncPayment(id, env)
    return reply()
  } catch {
    return reply(502)
  }
}
