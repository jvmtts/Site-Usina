import assert from 'node:assert/strict'
import test from 'node:test'
import { liveStock, registerSale } from './erp.mjs'

async function saleBody(t, order) {
  let body
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const url = String(input)
    if (url.includes('/v1/pessoas?')) return Response.json({ items: [{ id: 'c1', documento: order.customer_cpf }] })
    if (url.endsWith('/vendedores')) return Response.json([])
    if (url.endsWith('/proximo-numero')) return Response.json({ numero: 5 })
    body = JSON.parse(init.body)
    return Response.json({ id: 's1', numero: 5 })
  })
  await registerSale(order, {}, async () => 'token')
  return body
}

const base = {
  customer_cpf: '12345678909', reference: 'US-X', payment_id: '99', shipping_service: 'SEDEX',
  items: [{ erpId: 'p1', name: 'Casco', quantity: 1, unitCents: 10_000, discountCents: 1_000 }],
  freight_cents: 2_000, freight_discount_cents: 2_000, total_cents: 9_000, coupon_code: 'SORTEIO-NATAL', payment_method: 'pix',
}

test('venda com cupom soma o total pago', async t => {
  const body = await saleBody(t, base)
  const { itens, composicao_de_valor: value, condicao_pagamento: payment } = body
  const net = itens.reduce((sum, item) => sum + item.valor * item.quantidade, 0) + value.frete - value.desconto.valor
  assert.equal(net, 90)
  assert.equal(payment.parcelas[0].valor, 90)
  assert.match(body.observacoes, /Cupom SORTEIO-NATAL/)
})

test('pedido grátis registra parcela "Cupom"', async t => {
  const body = await saleBody(t, {
    ...base, payment_method: 'cupom', payment_id: 'CUPOM', total_cents: 0,
    items: [{ ...base.items[0], discountCents: 10_000 }],
  })
  assert.equal(body.condicao_pagamento.parcelas[0].descricao, 'Cupom')
  assert.equal(body.condicao_pagamento.parcelas[0].valor, 0)
  assert.equal(body.condicao_pagamento.tipo_pagamento, 'OUTRO')
  assert.doesNotMatch(body.observacoes, /Mercado Pago/)
})

test('estoque ao vivo tenta de novo quando o Conta Azul está ocupado', async t => {
  const original = globalThis.fetch
  t.after(() => { globalThis.fetch = original })
  t.mock.method(console, 'error', () => {})
  let calls = 0
  globalThis.fetch = async () => (++calls === 1
    ? new Response('{}', { status: 429, headers: { 'retry-after': '0' } })
    : Response.json({ estoque: { quantidade_disponivel: 2 } }))
  const [line] = await liveStock([{ erpId: 'x' }], {}, async () => 'token')
  assert.equal(line.available, 2)
  assert.equal(calls, 2)

  calls = 0
  globalThis.fetch = async () => { calls++; return new Response('{}', { status: 503 }) }
  await assert.rejects(liveStock([{ erpId: 'x' }], {}, async () => 'token'), /conferir o estoque/)
  assert.equal(calls, 3)
})
