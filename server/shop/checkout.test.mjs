import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { test } from 'node:test'
import { canPay, handleMercadoPagoWebhook, payApprovedOrder, reconcileAll, reconcilePending, registerPaid, startCheckout, syncPayment, validSignature } from './checkout.mjs'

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

function notification(paymentId, { secret = env.MERCADO_PAGO_WEBHOOK_SECRET, type = 'order' } = {}) {
  const ts = '1764600000'
  const requestId = 'req-123'
  const v1 = createHmac('sha256', secret).update(`id:${paymentId.toLowerCase()};request-id:${requestId};ts:${ts};`).digest('hex')
  return new Request(`https://loja.example/api/mercadopago?data.id=${paymentId}&type=${type}`, {
    method: 'POST',
    headers: { 'x-signature': `ts=${ts},v1=${v1}`, 'x-request-id': requestId, 'Content-Type': 'application/json' },
    body: JSON.stringify({ type, data: { id: paymentId } }),
  })
}

test('assinatura do Mercado Pago confere só com a chave secreta certa', () => {
  assert.equal(validSignature(notification('ORDTST01ABC'), 'ordtst01abc', env.MERCADO_PAGO_WEBHOOK_SECRET), true)
  assert.equal(validSignature(notification('ORDTST01ABC', { secret: 'outra-chave-0123456789' }), 'ordtst01abc', env.MERCADO_PAGO_WEBHOOK_SECRET), false)
  assert.equal(validSignature(notification('ORDTST01ABC'), 'ordtst01abd', env.MERCADO_PAGO_WEBHOOK_SECRET), false)
})

test('pagamento só aparece para a conta de teste enquanto o modo real está desligado', () => {
  const tester = { email: env.LOJA_PEDIDO_TESTE_EMAIL, email_confirmed_at: '2026-12-01' }
  const visitor = { email: 'cliente@example.test', email_confirmed_at: '2026-12-01' }
  assert.equal(canPay(tester, env), true)
  assert.equal(canPay(visitor, env), false)
  assert.equal(canPay(visitor, { ...env, MERCADO_PAGO_LIVE: 'true' }), true)
  assert.equal(canPay(tester, { ...env, MERCADO_PAGO_ACCESS_TOKEN: '' }), false)
})

const mpOrder = 'ORDTST01KS5AJ6HTK2HRQ3XJ3C2JCKP9'

test('aviso assinado consulta a order no Mercado Pago e marca o pedido como pago', async t => {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const url = String(input)
    calls.push({ url, body: init?.body && JSON.parse(init.body) })
    if (url === 'https://api.mercadopago.com/v1/orders/' + mpOrder) {
      assert.equal(init.headers.Authorization, 'Bearer ' + env.MERCADO_PAGO_ACCESS_TOKEN)
      return Response.json({
        id: mpOrder, status: 'processed', status_detail: 'accredited', external_reference: orderId, currency: 'BRL', total_paid_amount: '202.50',
      })
    }
    if (url.endsWith('/rest/v1/rpc/shop_settle_order')) return Response.json('paid')
    if (url.endsWith('/rest/v1/rpc/shop_claim_erp')) return Response.json(null)
    throw new Error('consulta inesperada ' + url)
  })

  assert.equal((await handleMercadoPagoWebhook(notification(mpOrder), env)).status, 200)
  assert.deepEqual(calls.find(call => call.url.endsWith('/shop_settle_order')).body, {
    p_token: env.LOJA_CHECKOUT_TOKEN, p_order: orderId, p_payment_id: mpOrder, p_status: 'paid', p_amount_cents: 20250,
  })
  // A paid order is then handed to the Conta Azul step.
  assert.ok(calls.at(-1).url.endsWith('/shop_claim_erp'))

  calls.length = 0
  assert.equal((await handleMercadoPagoWebhook(notification(mpOrder, { secret: 'falsa-0123456789abcdef' }), env)).status, 401)
  assert.equal(calls.length, 0)
})

test('order aguardando, de teste no modo real ou de outra moeda não muda o pedido', async t => {
  let order = { id: mpOrder, status: 'action_required', status_detail: 'waiting_payment', external_reference: orderId, currency: 'BRL', total_paid_amount: '0.00' }
  let settled = 0
  t.mock.method(globalThis, 'fetch', async input => {
    if (String(input).endsWith('/rest/v1/rpc/shop_settle_order')) { settled++; return Response.json('paid') }
    return Response.json(order)
  })
  assert.equal((await handleMercadoPagoWebhook(notification(mpOrder), env)).status, 200)
  order = { ...order, status: 'processed', status_detail: 'accredited', currency: 'USD' }
  assert.equal((await handleMercadoPagoWebhook(notification(mpOrder), env)).status, 200)
  order = { ...order, currency: 'BRL' }
  assert.equal((await handleMercadoPagoWebhook(notification(mpOrder), { ...env, MERCADO_PAGO_LIVE: 'true' })).status, 200)
  assert.equal(settled, 0)
})

test('ao voltar do Mercado Pago o site confere o pagamento mesmo sem aviso', async t => {
  const settled = []
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const url = String(input)
    if (url === 'https://api.mercadopago.com/v1/orders/' + mpOrder) {
      return Response.json({ id: mpOrder, status: 'processed', status_detail: 'accredited', external_reference: orderId, currency: 'BRL', total_paid_amount: '55.66' })
    }
    if (url.endsWith('/rest/v1/rpc/shop_settle_order')) { settled.push(JSON.parse(init.body)); return Response.json('paid') }
    if (url.endsWith('/rest/v1/rpc/shop_claim_erp')) return Response.json(null)
    throw new Error('consulta inesperada ' + url)
  })
  const query = { select: () => query, eq: () => query, like: () => query, is: () => query, neq: () => query, order: () => query, limit: async () => ({ data: [{ payment_id: mpOrder }, { payment_id: 'x' }], error: null }) }
  await reconcilePending({ from: () => query }, env)
  assert.deepEqual(settled, [{ p_token: env.LOJA_CHECKOUT_TOKEN, p_order: orderId, p_payment_id: mpOrder, p_status: 'paid', p_amount_cents: 5566 }])
})

test('venda paga vai uma vez para o Conta Azul e a falha fica salva para nova tentativa', async t => {
  const finished = []
  let claimable = true
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const url = String(input)
    if (url.endsWith('/rest/v1/rpc/shop_claim_erp')) {
      const order = claimable ? { id: orderId, reference: 'US-ABC', items: [{ erpId: 'erp-1', quantity: 1, unitCents: 5000 }] } : null
      claimable = false
      return Response.json(order)
    }
    if (url.endsWith('/rest/v1/rpc/shop_finish_erp')) { finished.push(JSON.parse(init.body)); return new Response(null, { status: 204 }) }
    throw new Error('consulta inesperada ' + url)
  })
  const sales = []
  const saleFor = async order => { sales.push(order); return { id: 'venda-1', numero: 77 } }
  await registerPaid(orderId, 'pix', env, saleFor)
  await registerPaid(orderId, 'pix', env, saleFor)
  assert.equal(sales.length, 1)
  assert.equal(sales[0].payment_method, 'pix')
  assert.deepEqual(finished, [{ p_token: env.LOJA_CHECKOUT_TOKEN, p_order: orderId, p_sale_id: 'venda-1', p_sale_number: 77, p_error: null }])

  claimable = true
  finished.length = 0
  await registerPaid(orderId, 'card', env, async () => { throw new Error('O Conta Azul recusou POST /v1/venda (HTTP 400)') })
  assert.deepEqual(finished, [{ p_token: env.LOJA_CHECKOUT_TOKEN, p_order: orderId, p_sale_id: null, p_sale_number: null,
    p_error: 'O Conta Azul recusou POST /v1/venda (HTTP 400)' }])
})

test('conferência agendada confere pagamentos e vendas sem o cliente voltar ao site', async t => {
  const synced = []
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const url = String(input)
    if (url.endsWith('/rest/v1/rpc/shop_checkout_housekeeping')) {
      assert.deepEqual(JSON.parse(init.body), { p_token: env.LOJA_CHECKOUT_TOKEN })
      return Response.json([{ payment_id: mpOrder }, { payment_id: 'invalido' }])
    }
    if (url === 'https://api.mercadopago.com/v1/orders/' + mpOrder) {
      return Response.json({ id: mpOrder, status: 'expired', status_detail: 'expired', external_reference: orderId, currency: 'BRL', total_paid_amount: '0' })
    }
    if (url.endsWith('/rest/v1/rpc/shop_settle_order')) { synced.push(JSON.parse(init.body)); return Response.json('cancelled') }
    throw new Error('consulta inesperada ' + url)
  })
  assert.equal(await reconcileAll(env), 1)
  assert.equal(synced[0].p_status, 'cancelled')
  assert.equal(await reconcileAll({ ...env, MERCADO_PAGO_ACCESS_TOKEN: '' }), 0)
})

test('cartão recusado não fecha o pedido; estorno cancela', async t => {
  const settled = []
  let order
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const url = String(input)
    if (url === 'https://api.mercadopago.com/v1/orders/' + mpOrder) return Response.json(order)
    if (url.endsWith('/rest/v1/rpc/shop_settle_order')) {
      const body = JSON.parse(init.body)
      settled.push(body.p_status)
      return Response.json(body.p_status)
    }
    throw new Error('consulta inesperada ' + url)
  })
  const base = { id: mpOrder, external_reference: orderId, currency: 'BRL', total_paid_amount: '10.00' }
  order = { ...base, status: 'failed', status_detail: 'rejected_by_issuer' }
  assert.equal(await syncPayment(mpOrder, env), null)
  order = { ...base, status: 'canceled', status_detail: 'expired' }
  assert.equal(await syncPayment(mpOrder, env), 'cancelled')
  order = { ...base, status: 'refunded', status_detail: 'refunded' }
  assert.equal(await syncPayment(mpOrder, env), 'refunded')
  assert.deepEqual(settled, ['cancelled', 'refunded'])
})

test('pedido aprovado na análise abre o pagamento com os valores guardados; sem aprovação, não', async t => {
  const user = { email: 'tester@example.test', email_confirmed_at: '2026-12-01T00:00:00Z' }
  const location = new URL('https://loja.example/api/loja')
  let row = {
    id: orderId, reference: 'US-ABC', status: 'review', approved_at: null, total_cents: 700000, customer_name: 'Ana Souza',
    customer_email: 'ana@example.test', customer_cpf: '12345678909', shipping_service: 'SEDEX', freight_cents: 5000,
    items: [{ name: 'Casco', option: null, quantity: 1, unitCents: 695000 }],
  }
  const client = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: row, error: null }) }) }) }) }
  const sent = []
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const url = String(input)
    if (url === 'https://api.mercadopago.com/v1/orders') {
      sent.push(JSON.parse(init.body))
      return Response.json({ id: mpOrder, checkout_url: 'https://www.mercadopago.com.br/checkout/x' })
    }
    if (url.endsWith('/rest/v1/rpc/shop_attach_payment')) return new Response(null, { status: 204 })
    throw new Error('consulta inesperada ' + url)
  })

  await assert.rejects(payApprovedOrder(client, { orderId }, location, env, user), /não está liberado/)
  row = { ...row, status: 'pending', approved_at: '2026-12-07T12:00:00Z' }
  const result = await payApprovedOrder(client, { orderId }, location, env, user)
  assert.equal(result.redirectTo, 'https://www.mercadopago.com.br/checkout/x')
  assert.equal(sent[0].total_amount, '7000.00')
  assert.deepEqual(sent[0].config.payment_method, { not_allowed_types: ['ticket'], max_installments: 3 })
})

const addressId = '781b56d2-c6a8-450b-8615-7de23f2cfe6c'
const tester = { id: '558d77fe-5740-44ee-8b1e-d55152dd354e', email: env.LOJA_PEDIDO_TESTE_EMAIL, email_confirmed_at: '2026-12-01' }
const parcel = { weightKg: 0.6, lengthCm: 25, widthCm: 20, heightCm: 10 }
const tenPercent = { code: 'DEZ', kind: 'cart', valueType: 'percent', value: 10, productIds: [], productNames: [], includesShipping: false }

// Runs startCheckout against a fake Supabase client: `rpc` answers the database functions by name.
async function checkout(t, { preco, quantity, coupon, discount, rpc = {} }) {
  const calls = []
  const sent = []
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const url = String(input)
    if (url === 'https://api.mercadopago.com/v1/orders') {
      sent.push(JSON.parse(init.body))
      return Response.json({ id: mpOrder, checkout_url: 'https://www.mercadopago.com.br/checkout/x' })
    }
    if (url.endsWith('/rest/v1/rpc/shop_attach_payment')) return new Response(null, { status: 204 })
    if (url.endsWith('/rest/v1/rpc/shop_claim_erp')) { calls.push({ name: 'shop_claim_erp', args: JSON.parse(init.body) }); return Response.json(null) }
    throw new Error('consulta inesperada ' + url)
  })
  const address = { recipient: 'Ana Souza', postal_code: '02378120', street: 'Rua A', number: '1', complement: '', district: 'B', city: 'São Paulo', state: 'SP' }
  const query = data => {
    const chain = { select: () => chain, eq: () => chain, limit: async () => ({ data, error: null }), maybeSingle: async () => ({ data, error: null }) }
    return chain
  }
  const client = {
    from: table => query(table === 'shop_cart' ? [{ product_id: '7', option_id: '', quantity }] : address),
    rpc: async (name, args) => {
      calls.push({ name, args })
      if (rpc[name]) return rpc[name](args)
      return { data: name === 'shop_find_coupon' ? coupon : 'US-ABC', error: null }
    },
  }
  const catalog = async () => ({ products: [{ id: '7', nome: 'Colete', preco, disponivel: true, availableQuantity: 10, embalagem: parcel }], erpIds: { 7: 'erp-7' } })
  const quote = async () => [{ service: 'SEDEX', amountCents: 1100, businessDays: 1 }]
  const subtotal = Math.round(preco * 100) * quantity
  const command = {
    orderId, addressId, lines: [{ product_id: '7', option_id: '', quantity }], service: 'SEDEX', subtotal, freight: 1100,
    discount, postalCode: '02378120', cpf: '52998224725', phone: '11964467000', couponCode: coupon?.code ?? null,
  }
  const stockFor = async lines => lines.map(line => ({ ...line, available: 10 }))
  const result = startCheckout(client, command, new URL('https://loja.example/api/loja'), env, catalog, quote, tester, stockFor)
  return { result, calls, sent }
}

test('aplica cupom de 10% e o checkout cobra o total com desconto', async t => {
  const { result, calls, sent } = await checkout(t, { preco: 33.33, quantity: 3, coupon: tenPercent, discount: 1000 })
  assert.equal((await result).redirectTo, 'https://www.mercadopago.com.br/checkout/x')
  const order = calls.find(call => call.name === 'shop_create_order').args
  assert.equal(order.p_total, 10_099)
  assert.equal(order.p_coupon, 'DEZ')
  assert.equal(order.p_details.couponCode, 'DEZ')
  assert.equal(order.p_details.discountCents, 1000)
  assert.equal(order.p_details.freightDiscountCents, 0)
  assert.equal(order.p_details.items[0].discountCents, 1000)
  assert.equal(order.p_details.freightCents, 1100)
  assert.equal(sent[0].total_amount, '100.99')
  // 9.999 - 1.000 over 3 units does not divide evenly: 1 unit at 29,99 and 2 at 30,00, plus the freight.
  assert.deepEqual(sent[0].items, [
    { title: 'Colete', quantity: 1, unit_price: '29.99' },
    { title: 'Colete', quantity: 2, unit_price: '30.00' },
    { title: 'Frete SEDEX', quantity: 1, unit_price: '11.00' },
  ])
  const sum = sent[0].items.reduce((total, item) => total + Math.round(Number(item.unit_price) * 100) * item.quantity, 0)
  assert.equal(sum, 10_099)
})

test('pedido de R$ 4.000 com cupom de 50% vai direto ao pagamento', async t => {
  const half = { ...tenPercent, code: 'METADE', value: 50 }
  const { result, calls, sent } = await checkout(t, { preco: 4000, quantity: 1, coupon: half, discount: 200_000 })
  assert.ok((await result).redirectTo)
  const order = calls.find(call => call.name === 'shop_create_order').args
  assert.equal(order.p_review, false)
  assert.equal(order.p_total, 201_100)
  assert.equal(sent[0].total_amount, '2011.00')
})

test('pedido que zera com cupom não chama o Mercado Pago', async t => {
  const free = { ...tenPercent, code: 'TUDO', value: 100, includesShipping: true }
  const { result, calls, sent } = await checkout(t, {
    preco: 99.99, quantity: 1, coupon: free, discount: 11_099,
    rpc: { shop_confirm_free_order: () => ({ data: 'paid', error: null }) },
  })
  assert.deepEqual(await result, { ok: true, reference: 'US-ABC', paid: true })
  assert.equal(sent.length, 0)
  assert.equal(calls.find(call => call.name === 'shop_create_order').args.p_total, 0)
  assert.deepEqual(calls.find(call => call.name === 'shop_confirm_free_order').args, { p_token: env.LOJA_CHECKOUT_TOKEN, p_order: orderId })
  assert.equal(calls.find(call => call.name === 'shop_claim_erp').args.p_order, orderId)
})

test('desconto diferente do recalculado dá 409', async t => {
  const { result, calls } = await checkout(t, { preco: 33.33, quantity: 3, coupon: tenPercent, discount: 999 })
  await assert.rejects(result, { status: 409 })
  assert.equal(calls.some(call => call.name === 'shop_create_order'), false)
  const plain = await checkout(t, { preco: 33.33, quantity: 3, coupon: null, discount: 1000 })
  await assert.rejects(plain.result, { status: 409 })
})

test('cupom recusado pelo banco no checkout devolve a mensagem', async t => {
  const refused = { shop_create_order: () => ({ data: null, error: { code: 'PT422', message: 'Você já usou este cupom.' } }) }
  const used = await checkout(t, { preco: 33.33, quantity: 3, coupon: tenPercent, discount: 1000, rpc: refused })
  await assert.rejects(used.result, { status: 422, message: 'Você já usou este cupom.' })
  const missing = await checkout(t, { preco: 33.33, quantity: 3, coupon: tenPercent, discount: 1000,
    rpc: { shop_find_coupon: () => ({ data: null, error: null }) } })
  await assert.rejects(missing.result, { status: 422, message: 'Cupom não encontrado.' })
  const guessing = await checkout(t, { preco: 33.33, quantity: 3, coupon: tenPercent, discount: 1000,
    rpc: { shop_find_coupon: () => ({ data: null, error: { code: 'PT429', message: 'x' } }) } })
  await assert.rejects(guessing.result, { status: 429, message: 'Muitas tentativas. Tente de novo em alguns minutos.' })
})

test('conferência agendada registra no Conta Azul o pedido pago com cupom', async t => {
  const claimed = []
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const url = String(input)
    if (url.endsWith('/rest/v1/rpc/shop_checkout_housekeeping')) return Response.json([{ payment_id: 'CUPOM:' + orderId }])
    if (url.endsWith('/rest/v1/rpc/shop_claim_erp')) { claimed.push(JSON.parse(init.body).p_order); return Response.json(null) }
    throw new Error('consulta inesperada ' + url)
  })
  assert.equal(await reconcileAll(env), 1)
  assert.deepEqual(claimed, [orderId])
})
