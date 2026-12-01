import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { test } from 'node:test'
import { canPay, handleMercadoPagoWebhook, validSignature } from './checkout.mjs'

const env = {
  MERCADO_PAGO_ACCESS_TOKEN: 'APP_USR-1234567890123456-abcdefabcdef',
  MERCADO_PAGO_WEBHOOK_SECRET: 'segredo-do-webhook-0123456789',
  LOJA_CHECKOUT_TOKEN: 'c'.repeat(43),
  LOJA_SUPABASE_URL: 'https://example.supabase.co',
  LOJA_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_fixture',
  LOJA_PEDIDO_TESTE_EMAIL: 'tester@example.test',
  LOJA_PEDIDO_TESTE_TOKEN: 'v'.repeat(43),
}
const orderId = '3b571033-3c48-431d-8456-94af2b0948b2'

function notification(paymentId, { secret = env.MERCADO_PAGO_WEBHOOK_SECRET, type = 'payment' } = {}) {
  const ts = '1764600000'
  const requestId = 'req-123'
  const v1 = createHmac('sha256', secret).update(`id:${paymentId};request-id:${requestId};ts:${ts};`).digest('hex')
  return new Request(`https://loja.example/api/mercadopago?data.id=${paymentId}&type=${type}`, {
    method: 'POST',
    headers: { 'x-signature': `ts=${ts},v1=${v1}`, 'x-request-id': requestId, 'Content-Type': 'application/json' },
    body: JSON.stringify({ type, data: { id: paymentId } }),
  })
}

test('assinatura do Mercado Pago confere só com a chave secreta certa', () => {
  assert.equal(validSignature(notification('123'), '123', env.MERCADO_PAGO_WEBHOOK_SECRET), true)
  assert.equal(validSignature(notification('123', { secret: 'outra-chave-0123456789' }), '123', env.MERCADO_PAGO_WEBHOOK_SECRET), false)
  assert.equal(validSignature(notification('123'), '124', env.MERCADO_PAGO_WEBHOOK_SECRET), false)
})

test('pagamento só aparece para a conta de teste enquanto o modo real está desligado', () => {
  const tester = { email: env.LOJA_PEDIDO_TESTE_EMAIL, email_confirmed_at: '2026-12-01' }
  const visitor = { email: 'cliente@example.test', email_confirmed_at: '2026-12-01' }
  assert.equal(canPay(tester, env), true)
  assert.equal(canPay(visitor, env), false)
  assert.equal(canPay(visitor, { ...env, MERCADO_PAGO_LIVE: 'true' }), true)
  assert.equal(canPay(tester, { ...env, MERCADO_PAGO_ACCESS_TOKEN: '' }), false)
})

test('aviso assinado consulta o pagamento no Mercado Pago e marca o pedido como pago', async t => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const url = String(input)
    calls.push({ url, body: init?.body && JSON.parse(init.body) })
    if (url === 'https://api.mercadopago.com/v1/payments/987') {
      assert.equal(init.headers.Authorization, 'Bearer ' + env.MERCADO_PAGO_ACCESS_TOKEN)
      return Response.json({ id: 987, status: 'approved', external_reference: orderId, currency_id: 'BRL', transaction_amount: 202.5 })
    }
    if (url.endsWith('/rest/v1/rpc/shop_settle_order')) return Response.json('paid')
    throw new Error('consulta inesperada ' + url)
  })

  assert.equal((await handleMercadoPagoWebhook(notification('987'), env)).status, 200)
  assert.deepEqual(calls.at(-1).body, {
    p_token: env.LOJA_CHECKOUT_TOKEN, p_order: orderId, p_payment_id: '987', p_status: 'paid', p_amount_cents: 20250,
  })

  calls.length = 0
  assert.equal((await handleMercadoPagoWebhook(notification('987', { secret: 'falsa-0123456789abcdef' }), env)).status, 401)
  assert.equal(calls.length, 0)
})

test('pagamento pendente, de teste no modo real ou de outra moeda não muda o pedido', async t => {
  let payment = { id: 5, status: 'pending', external_reference: orderId, currency_id: 'BRL', transaction_amount: 10 }
  let settled = 0
  t.mock.method(globalThis, 'fetch', async input => {
    if (String(input).endsWith('/rest/v1/rpc/shop_settle_order')) { settled++; return Response.json('paid') }
    return Response.json(payment)
  })
  assert.equal((await handleMercadoPagoWebhook(notification('5'), env)).status, 200)
  payment = { ...payment, status: 'approved', currency_id: 'USD' }
  assert.equal((await handleMercadoPagoWebhook(notification('5'), env)).status, 200)
  payment = { ...payment, currency_id: 'BRL', live_mode: false }
  assert.equal((await handleMercadoPagoWebhook(notification('5'), { ...env, MERCADO_PAGO_LIVE: 'true' })).status, 200)
  assert.equal(settled, 0)
})
