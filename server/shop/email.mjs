import { waitUntil } from '@vercel/functions'
import { store } from './store.mjs'

// Same contact data as src/config/company.ts (the server cannot import TypeScript).
const whatsapp = 'https://wa.me/5511964467000'
const whatsappLabel = '(11) 96446-7000'
const accent = '#ff7b00'

const money = cents => (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const escape = text => String(text ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char])
const firstName = name => escape(String(name ?? '').trim().split(/\s+/)[0] || 'cliente')

function siteUrl(env) {
  // Vercel gives the production domain (the custom one once it is connected).
  const host = env.LOJA_SITE_URL ?? (env.VERCEL_PROJECT_PRODUCTION_URL && 'https://' + env.VERCEL_PROJECT_PRODUCTION_URL)
  return host || 'https://site-usina-khaki.vercel.app'
}

function button(href, label) {
  return `<p style="margin:28px 0"><a href="${escape(href)}" style="display:inline-block;padding:14px 26px;border-radius:6px;` +
    `background:${accent};color:#fff;font-weight:700;text-decoration:none">${escape(label)}</a></p>`
}

function summary(order) {
  const items = Array.isArray(order.items) ? order.items : []
  const rows = items.map(item => `<tr><td style="padding:8px 0;border-bottom:1px solid #eee">${item.quantity}× ${escape(item.name)}` +
    `${item.option ? ' — ' + escape(item.option) : ''}</td><td style="padding:8px 0;border-bottom:1px solid #eee;text-align:right;` +
    `white-space:nowrap">${money(item.unitCents * item.quantity)}</td></tr>`).join('')
  const freight = order.freight_cents == null ? '' : `<tr><td style="padding:8px 0">Frete ${escape(order.shipping_service ?? '')}</td>` +
    `<td style="padding:8px 0;text-align:right">${money(order.freight_cents)}</td></tr>`
  const off = (order.discount_cents ?? 0) + (order.freight_discount_cents ?? 0)
  const coupon = order.coupon_code && off > 0 ? `<tr><td style="padding:8px 0">Cupom ${escape(order.coupon_code)}</td>` +
    `<td style="padding:8px 0;text-align:right;white-space:nowrap">−${money(off)}</td></tr>` : ''
  const address = order.shipping_address
  const place = address ? `<p style="margin:18px 0 0;color:#555;font-size:14px;line-height:1.5"><strong>Entrega:</strong> ` +
    `${escape(address.recipient)} · ${escape(address.street)}, ${escape(address.number)}` +
    `${address.complement ? ' · ' + escape(address.complement) : ''} · ${escape(address.district)} · ` +
    `${escape(address.city)}/${escape(address.state)}</p>` : ''
  return `<table style="width:100%;border-collapse:collapse;font-size:14px">${rows}${freight}${coupon}<tr><td style="padding:10px 0;` +
    `font-weight:700">Total</td><td style="padding:10px 0;text-align:right;font-weight:700">${money(order.total_cents)}</td></tr>` +
    `</table>${place}`
}

// Subject and body per e-mail kind. Every body says what happened and what, if anything, the customer has to do.
export function composeEmail(order, env) {
  const orders = siteUrl(env) + '/conta/pedidos'
  const hello = `<p>Olá, ${firstName(order.customer_name)}!</p>`
  const ref = escape(order.reference)
  const code = order.tracking_code
  const content = {
    review: ['Recebemos seu pedido ' + order.reference,
      `${hello}<p>Recebemos o pedido <strong>${ref}</strong>. Como ele passa de R$ 3.000, nossa equipe confere os dados ` +
      `antes do pagamento e vai entrar em contato com você em breve.</p><p><strong>Nenhuma cobrança foi feita.</strong> ` +
      `Assim que o pedido for aprovado, avisamos por aqui e o botão de pagamento aparece em Meus pedidos.</p>${summary(order)}`],
    approved: ['Pedido ' + order.reference + ' aprovado: já pode pagar',
      `${hello}<p>Seu pedido <strong>${ref}</strong> foi aprovado pela nossa equipe. O pagamento fica disponível ` +
      `por <strong>2 dias</strong> em Meus pedidos.</p>${button(orders, 'Pagar agora')}${summary(order)}`],
    rejected: ['Não foi possível aprovar o pedido ' + order.reference,
      `${hello}<p>Não conseguimos aprovar o pedido <strong>${ref}</strong>. <strong>Nenhuma cobrança foi feita</strong> ` +
      `e os produtos voltaram para o estoque.</p><p>Se quiser entender o motivo ou montar o pedido de outro jeito, ` +
      `fale com a gente no WhatsApp.</p>`],
    paid: ['Pagamento confirmado: pedido ' + order.reference,
      `${hello}<p>Recebemos o pagamento do pedido <strong>${ref}</strong>. Agora vamos separar e postar os produtos ` +
      `em até 3 dias úteis. Quando o pedido for postado, você recebe o código de rastreio por e-mail.</p>` +
      `${summary(order)}${button(orders, 'Acompanhar pedido')}`],
    shipped: ['Pedido ' + order.reference + ' postado',
      `${hello}<p>Seu pedido <strong>${ref}</strong> foi postado nos Correios.</p>` +
      (code ? `<p style="font-size:16px">Código de rastreio: <strong style="letter-spacing:.05em">${escape(code)}</strong></p>` : '') +
      `${button(orders, 'Acompanhar entrega')}<p>Em Meus pedidos, o botão "Acompanhar nos Correios" abre o rastreio.</p>`],
    refunded: ['Pedido ' + order.reference + ' cancelado',
      `${hello}<p>O pedido <strong>${ref}</strong> foi cancelado e o valor foi devolvido pelo Mercado Pago. No cartão, ` +
      `o estorno pode levar até 2 faturas para aparecer, conforme o banco.</p>`],
  }[order.kind]
  if (!content) return null
  const [subject, body] = content
  const html = `<!doctype html><html lang="pt-BR"><body style="margin:0;background:#f4f4f1;font-family:Arial,Helvetica,sans-serif;` +
    `color:#121212"><div style="max-width:560px;margin:0 auto;padding:28px 18px"><div style="background:#fff;border-radius:10px;` +
    `padding:28px 26px;border-top:4px solid ${accent};font-size:15px;line-height:1.6">` +
    `<p style="margin:0 0 18px;font-size:13px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:${accent}">` +
    `Usina do Jet</p>${body}</div><p style="margin:18px 6px 0;color:#777;font-size:12px;line-height:1.5">Dúvida ou problema? ` +
    `Fale com a gente no <a href="${whatsapp}" style="color:#555">WhatsApp ${whatsappLabel}</a>. Este é um e-mail ` +
    `automático sobre o seu pedido.</p></div></body></html>`
  return { subject, html }
}

// Sends what the queue holds. Without the Resend key or sender (domain not ready yet) nothing is claimed, so the
// e-mails wait in the queue for up to 3 days.
export async function sendQueuedEmails(env = process.env) {
  if (!/^re_\w{10,}$/.test(env.RESEND_API_KEY ?? '') || !env.LOJA_EMAIL_FROM?.includes('@')) return 0
  const response = await store('shop_email_batch', {}, env)
  if (!response.ok) throw new Error('Fila de e-mails indisponível (HTTP ' + response.status + ').')
  const rows = await response.json()
  let sent = 0
  for (const order of rows) {
    let failure = null
    try {
      const email = composeEmail(order, env)
      if (!email || !order.customer_email) throw new Error('E-mail sem conteúdo ou destinatário.')
      const result = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + env.RESEND_API_KEY, 'Content-Type': 'application/json',
          'Idempotency-Key': 'pedido-' + order.reference + '-' + order.kind,
        },
        body: JSON.stringify({
          from: env.LOJA_EMAIL_FROM, to: [order.customer_email], subject: email.subject, html: email.html,
          ...(env.LOJA_EMAIL_REPLY_TO && { reply_to: [env.LOJA_EMAIL_REPLY_TO] }),
        }),
        signal: AbortSignal.timeout(10_000),
      })
      if (!result.ok) throw new Error('Resend recusou (HTTP ' + result.status + '): ' + (await result.text()).slice(0, 200))
      sent++
    } catch (error) {
      failure = error instanceof Error ? error.message : 'Falha ao enviar.'
      console.error('E-mail do pedido não enviado', { reference: order.reference, kind: order.kind, failure })
    }
    await store('shop_email_done', { p_id: order.id, p_error: failure }, env).catch(() => null)
  }
  return sent
}

// Right after a change made by the site; the 15-minute schedule covers the rest (Portal changes, failures).
export function sendQueuedEmailsLater(env = process.env) {
  waitUntil(sendQueuedEmails(env).catch(error => console.error('Envio de e-mails falhou', String(error))))
}
