import { createHash } from 'node:crypto'
import { isIP } from 'node:net'
import { BROWSER_EVENTS, CONSENT_COOKIE, META_PIXEL_ID } from '../src/config/meta.mjs'
import { catalogPriceCents } from '../src/shop/cart-price.mjs'
import { storage } from './catalog/settings.mjs'

const api = 'https://graph.facebook.com/v27.0/' + META_PIXEL_ID + '/events'
const sha = value => createHash('sha256').update(value).digest('hex')
const plain = value => String(value ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')
const digits = value => String(value ?? '').replace(/\D/g, '')
const now = () => Math.floor(Date.now() / 1000)

function cookie(header, name) {
  const part = header.split(/;\s*/).find(item => item.startsWith(name + '='))
  return part?.slice(name.length + 1)
}

/** A pessoa aceitou os cookies de anúncios no aviso do site (LGPD). */
export const accepted = request => cookie(request.headers.get('cookie') ?? '', CONSENT_COOKIE) === 'aceito'

/** Dados do navegador que ajudam a Meta a reconhecer a pessoa (IP, navegador e os cookies do próprio pixel). */
export function visitor(request, env = process.env) {
  const ip = env.VERCEL === '1' && request.headers.get('x-vercel-forwarded-for')?.split(',')[0].trim()
  const cookies = request.headers.get('cookie') ?? ''
  const fbp = cookie(cookies, '_fbp')
  const fbc = cookie(cookies, '_fbc')
  return {
    ...(ip && isIP(ip) && { client_ip_address: ip }),
    client_user_agent: (request.headers.get('user-agent') ?? '').slice(0, 512),
    ...(fbp && /^fb\.\d\.\d{10,16}\.\d{1,32}$/.test(fbp) && { fbp }),
    ...(fbc && /^fb\.\d\.\d{10,16}\.[\w-]{1,500}$/.test(fbc) && { fbc }),
  }
}

/** Só os campos que a Meta usa, com tamanhos limitados: o navegador pode mandar qualquer coisa. */
export function cleanData(data) {
  const ids = Array.isArray(data?.content_ids) ? data.content_ids.filter(id => typeof id === 'string' && /^[\w.-]{1,64}$/.test(id)).slice(0, 50) : []
  const value = Number(data?.value)
  const items = Number(data?.num_items)
  return {
    currency: 'BRL',
    ...(ids.length && { content_ids: ids, content_type: 'product' }),
    ...(Number.isFinite(value) && value >= 0 && value <= 1_000_000 && { value: Math.round(value * 100) / 100 }),
    ...(Number.isInteger(items) && items > 0 && items < 1000 && { num_items: items }),
  }
}

/** Manda eventos para a API de Conversões. Sem token configurado não faz nada; erro da Meta nunca derruba a loja. */
export async function sendEvents(events, env = process.env, fetcher = fetch) {
  const token = env.META_CAPI_TOKEN?.trim()
  if (!token || !events.length) return false
  const testCode = env.META_TEST_EVENT_CODE?.trim()
  try {
    const response = await fetcher(api, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: events, access_token: token, ...(testCode && { test_event_code: testCode }) }),
    })
    if (!response.ok) console.error('Meta recusou eventos', response.status, (await response.text().catch(() => '')).slice(0, 300))
    return response.ok
  } catch (error) {
    console.error('API de Conversões indisponível', String(error))
    return false
  }
}

/** /api/meta-evento: o mesmo evento do pixel, repassado pelo servidor com o mesmo event_id. */
export async function handleBrowserEvent(request, env = process.env, fetcher = fetch) {
  const reply = status => new Response(null, { status, headers: { 'Cache-Control': 'no-store' } })
  if (request.method !== 'POST') return reply(405)
  const site = new URL(request.url).origin
  const origin = request.headers.get('origin')
  if (origin && origin !== site) return reply(403)
  const text = await request.text()
  if (text.length > 4000) return reply(413)
  let body
  try { body = JSON.parse(text) } catch { return reply(400) }
  const page = typeof body?.url === 'string' && URL.canParse(body.url) ? new URL(body.url) : null
  if (!BROWSER_EVENTS.includes(body?.name) || !/^[\w-]{8,64}$/.test(body?.eventId ?? '') || page?.origin !== site) return reply(400)
  if (!accepted(request)) return reply(204)
  await sendEvents([{
    event_name: body.name, event_id: body.eventId, event_time: now(), action_source: 'website',
    event_source_url: page.href.slice(0, 1000), user_data: visitor(request, env), custom_data: cleanData(body.data),
  }], env, fetcher)
  return reply(204)
}

const checkoutKey = orderId => 'meta-checkout:' + orderId

/** Guarda o navegador de quem abriu o pagamento: a confirmação chega depois, pelo aviso do Mercado Pago, sem navegador. */
export async function rememberCheckout(orderId, request, env = process.env, store) {
  // Sem aceite, nada fica guardado e o Purchase desse pedido não vai para a Meta.
  if (!env.META_CAPI_TOKEN || !/^[0-9a-f-]{36}$/.test(orderId ?? '') || !accepted(request)) return
  const site = new URL(request.url).origin
  const referer = request.headers.get('referer')
  const url = referer && URL.canParse(referer) && new URL(referer).origin === site ? referer.slice(0, 1000) : site + '/finalizar'
  try {
    await (store ?? storage(env)).setTemporary(checkoutKey(orderId), { ...visitor(request, env), url }, 7 * 24 * 60 * 60)
  } catch (error) {
    console.error('Dados do pixel não guardados', String(error))
  }
}

/** Purchase da API de Conversões a partir do pedido pago (linha de shop_orders). */
export function purchaseEvent(order, visit) {
  const items = Array.isArray(order.items) ? order.items : []
  const address = order.shipping_address ?? {}
  const email = String(order.customer_email ?? '').trim().toLowerCase()
  const phone = digits(address.phone)
  const names = String(order.customer_name ?? '').trim().toLowerCase().split(/\s+/).filter(Boolean)
  const { url, ...browser } = visit
  return {
    event_name: 'Purchase',
    event_id: 'purchase-' + order.id,
    event_time: now(),
    action_source: 'website',
    event_source_url: url,
    user_data: {
      ...browser,
      ...(email && { em: [sha(email)], external_id: [sha(email)] }),
      ...(phone && { ph: [sha(phone.length > 11 ? phone : '55' + phone)] }),
      ...(names[0] && { fn: [sha(names[0])] }),
      ...(names.length > 1 && { ln: [sha(names.at(-1))] }),
      ...(address.city && { ct: [sha(plain(address.city))] }),
      ...(address.state && { st: [sha(plain(address.state))] }),
      ...(digits(address.postalCode) && { zp: [sha(digits(address.postalCode))] }),
      country: [sha('br')],
    },
    custom_data: {
      currency: 'BRL',
      value: order.total_cents / 100,
      order_id: order.reference,
      content_type: 'product',
      content_ids: [...new Set(items.map(item => String(item.productId)))],
      contents: items.map(item => ({ id: String(item.productId), quantity: item.quantity, item_price: item.unitCents / 100 })),
      num_items: items.reduce((total, item) => total + item.quantity, 0),
    },
  }
}

/** Manda o Purchase de um pedido pago, uma vez. Pagamento de teste só vai ao "Testar eventos", nunca à campanha. */
export async function sendPurchase(order, env = process.env, fetcher = fetch, store) {
  if (!env.META_CAPI_TOKEN || !order?.id) return
  if (env.MERCADO_PAGO_LIVE !== 'true' && !env.META_TEST_EVENT_CODE) return
  // erp_error preenchido: é uma nova tentativa de registrar a venda, e o Purchase já foi na primeira.
  if (order.erp_error) return
  let visit = null
  try { [visit] = await (store ?? storage(env)).read(checkoutKey(order.id)) } catch { /* segue sem os dados do navegador */ }
  // A Meta exige o navegador em eventos de site; sem ele (pedido aberto antes do pixel) o Purchase fica de fora.
  if (!visit?.client_user_agent) {
    console.warn('Purchase sem dados do navegador, não enviado', { orderId: order.id })
    return
  }
  await sendEvents([purchaseEvent(order, visit)], env, fetcher)
}

/** Feed do catálogo da Meta em CSV: um produto por linha, só os que têm foto, preço e página. */
export function catalogFeed(products, origin) {
  const cell = value => '"' + String(value).replace(/[\r\n\t]+/g, ' ').replace(/"/g, '""') + '"'
  const absolute = image => typeof image !== 'string' ? null
    : image.startsWith('https://') ? image : image.startsWith('/') ? origin + image : null
  const rows = [['id', 'title', 'description', 'availability', 'condition', 'price', 'link', 'image_link', 'additional_image_link', 'brand']]
  for (const product of products) {
    const options = product.opcoesEstoque ?? []
    const cents = catalogPriceCents(product.preco) ??
      Math.min(...options.map(option => catalogPriceCents(option.price) ?? Infinity))
    const images = (product.imagens ?? []).map(absolute).filter(Boolean)
    const title = String(product.nome ?? '').trim()
    if (!Number.isFinite(cents) || !images.length || !title) continue
    const inStock = product.disponivel && (options.length
      ? options.some(option => option.availableQuantity !== 0)
      : product.availableQuantity !== 0)
    const id = String(product.id)
    const description = String(product.descricao ?? '').trim() || title
    rows.push([
      id, title.slice(0, 200), description.slice(0, 5000), inStock ? 'in stock' : 'out of stock', 'new',
      (cents / 100).toFixed(2) + ' BRL', origin + '/catalogo/produto/' + encodeURIComponent(id), images[0],
      images.slice(1, 11).join(','), product.fichaTecnica?.Marca ?? product.fichaTecnica?.marca ?? 'Usina do Jet',
    ])
  }
  return rows.map(row => row.map(cell).join(',')).join('\n') + '\n'
}
