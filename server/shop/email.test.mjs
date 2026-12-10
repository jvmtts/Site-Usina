import assert from 'node:assert/strict'
import test from 'node:test'
import { composeEmail, sendQueuedEmails } from './email.mjs'

const env = {
  RESEND_API_KEY: 're_0123456789abcdef', LOJA_EMAIL_FROM: 'Usina do Jet <pedidos@usina.test>',
  LOJA_SITE_URL: 'https://loja.test', LOJA_CHECKOUT_TOKEN: 'c'.repeat(43),
  LOJA_SUPABASE_URL: 'https://example.supabase.co', LOJA_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fixture',
}
const order = {
  id: 7, kind: 'approved', reference: 'US-ABC', customer_name: 'Ana <b>Souza</b>', customer_email: 'ana@example.test',
  total_cents: 705000, freight_cents: 5000, shipping_service: 'SEDEX', tracking_code: null,
  shipping_address: { recipient: 'Ana', street: 'Rua A', number: '1', complement: 'Apto 2', district: 'Centro', city: 'SP', state: 'SP' },
  items: [{ name: 'Casco', option: null, quantity: 1, unitCents: 700000 }],
}

test('e-mail de aprovação leva ao pagamento e escapa o que o cliente digitou', () => {
  const email = composeEmail(order, env)
  assert.equal(email.subject, 'Pedido US-ABC aprovado: já pode pagar')
  assert.match(email.html, /href="https:\/\/loja\.test\/conta\/pedidos"/)
  assert.match(email.html, /Olá, Ana &lt;b&gt;Souza&lt;\/b&gt;!|Olá, Ana!/)
  assert.doesNotMatch(email.html, /<b>Souza/)
  assert.match(email.html, /Apto 2/)
  assert.equal(composeEmail({ ...order, kind: 'outro' }, env), null)
})

test('e-mail mostra a linha do cupom', () => {
  const html = composeEmail({ ...order, coupon_code: 'SORTEIO-NATAL', discount_cents: 1000, freight_discount_cents: 0 }, env).html
  assert.match(html, /Cupom SORTEIO-NATAL/)
  assert.match(html, /−R\$\s10,00/)
  assert.doesNotMatch(composeEmail(order, env).html, /Cupom/)
})

test('envia a fila uma vez por pedido e tipo, e marca falha para tentar de novo', async t => {
  const done = []
  const sent = []
  let resendStatus = 200
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const url = String(input)
    if (url.endsWith('/rpc/shop_email_batch')) return Response.json([order])
    if (url.endsWith('/rpc/shop_email_done')) { done.push(JSON.parse(init.body)); return new Response(null, { status: 204 }) }
    if (url === 'https://api.resend.com/emails') {
      sent.push({ key: init.headers['Idempotency-Key'], body: JSON.parse(init.body) })
      return new Response('{}', { status: resendStatus })
    }
    throw new Error('consulta inesperada ' + url)
  })
  t.mock.method(console, 'error', () => {})

  assert.equal(await sendQueuedEmails(env), 1)
  assert.equal(sent[0].key, 'pedido-US-ABC-approved')
  assert.deepEqual(sent[0].body.to, ['ana@example.test'])
  assert.equal(done[0].p_error, null)

  resendStatus = 422
  assert.equal(await sendQueuedEmails(env), 0)
  assert.match(done[1].p_error, /HTTP 422/)

  assert.equal(await sendQueuedEmails({ ...env, RESEND_API_KEY: '' }), 0)
  assert.equal(done.length, 2)
})
