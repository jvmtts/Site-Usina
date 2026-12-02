import { createHmac, timingSafeEqual } from 'node:crypto'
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

export async function startCheckout(client, command, location, env, loadCatalog, quote, user) {
  if (!canPay(user, env)) throw new ShopError(403, 'O pagamento online ainda não está disponível.')
  const { total, details } = await prepareOrder(client, command, location, env, loadCatalog, quote, user)
  const { data: reference, error } = await client.rpc('shop_create_order', {
    p_order: command.orderId, p_total: total, p_token: env.LOJA_CHECKOUT_TOKEN, p_details: details,
  })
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
      // Pix stops being payable after a day, so a pending order does not linger forever.
      expiration_time: 'P1D',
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
export async function syncPayment(mpId, env) {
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
  return response.ok ? status : null
}

// Customers coming back from Mercado Pago see the real status even if the notification was lost.
export async function reconcilePending(client, env) {
  if (!mercadoPagoReady(env)) return
  const { data, error } = await client.from('shop_orders').select('payment_id')
    .eq('status', 'pending').like('payment_id', 'ORD%').order('created_at', { ascending: false }).limit(3)
  if (error) return
  await Promise.all(data.filter(row => mpOrderId.test(row.payment_id)).map(row => syncPayment(row.payment_id, env).catch(() => null)))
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
  if (['failed', 'canceled', 'expired'].includes(order.status)) return 'cancelled'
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
