import assert from 'node:assert/strict'
import test from 'node:test'
import { applyCoupon, mercadoPagoItems, normalizeCode } from './coupon.mjs'
import { readAction } from './validation.mjs'

test('carrinho 10% reparte pelas linhas e a sobra vai para a mais cara', () => {
  const lines = [{ key: 'a', productId: 'a', name: 'A', quantity: 1, unitCents: 10_001 }, { key: 'b', productId: 'b', name: 'B', quantity: 2, unitCents: 3_333 }]
  const r = applyCoupon({ kind: 'cart', valueType: 'percent', value: 10, productIds: [], includesShipping: false }, lines, 2_500)
  assert.equal(r.productsDiscountCents, 1_667) // 10% de 16_667, arredondado
  assert.equal(r.lineDiscounts.a + r.lineDiscounts.b, 1_667)
  assert.equal(r.freightDiscountCents, 0)
})
test('valor fixo no carrinho não passa da soma dos produtos', () => {
  const r = applyCoupon({ kind: 'cart', valueType: 'fixed', value: 50_000, productIds: [], includesShipping: false }, [{ key: 'a', productId: 'a', name: 'A', quantity: 1, unitCents: 9_000 }], 2_000)
  assert.equal(r.discountCents, 9_000)
})
test('produtos 100% + frete cobre uma unidade, a mais cara', () => {
  const lines = [{ key: 'c', productId: 'colete', name: 'Colete', quantity: 3, unitCents: 38_900 }, { key: 'l', productId: 'luva', name: 'Luva', quantity: 1, unitCents: 5_500 }]
  const r = applyCoupon({ kind: 'products', valueType: 'percent', value: 100, productIds: ['colete', 'luva'], includesShipping: true }, lines, 3_060)
  assert.deepEqual(r.lineDiscounts, { c: 38_900 })
  assert.equal(r.freightDiscountCents, 3_060)
})
test('produtos sem item no carrinho recusa com os nomes', () => {
  const r = applyCoupon({ kind: 'products', valueType: 'percent', value: 5, productIds: ['colete'], productNames: ['Colete Hydro Citrus'], includesShipping: false }, [{ key: 'l', productId: 'luva', name: 'Luva', quantity: 1, unitCents: 5_500 }], 1_000)
  assert.equal(r.refusal, 'Este cupom vale para: Colete Hydro Citrus.')
})
test('frete grátis zera só o frete', () => {
  const r = applyCoupon({ kind: 'shipping', valueType: null, value: null, productIds: [], includesShipping: true }, [{ key: 'a', productId: 'a', name: 'A', quantity: 1, unitCents: 9_000 }], 2_580)
  assert.deepEqual([r.productsDiscountCents, r.freightDiscountCents], [0, 2_580])
})
test('valor fixo em produtos não passa do preço da unidade', () => {
  const r = applyCoupon({ kind: 'products', valueType: 'fixed', value: 10_000, productIds: ['a'], includesShipping: false }, [{ key: 'a', productId: 'a', name: 'A', quantity: 2, unitCents: 9_000 }], 0)
  assert.deepEqual(r.lineDiscounts, { a: 9_000 })
  assert.equal(r.discountCents, 9_000)
})
test('itens do Mercado Pago somam o total no centavo, partindo a linha e tirando a de R$ 0', () => {
  const items = mercadoPagoItems([{ title: 'Camisa', quantity: 3, unitCents: 10_000, discountCents: 1_001 }, { title: 'Brinde', quantity: 1, unitCents: 5_000, discountCents: 5_000 }], { title: 'Frete SEDEX', cents: 0 })
  const sum = items.reduce((t, i) => t + Math.round(Number(i.unit_price) * 100) * i.quantity, 0)
  assert.equal(sum, 30_000 - 1_001)
  assert.ok(items.every(i => Number(i.unit_price) > 0))
  assert.equal(items.length, 2) // 1 × 96,67 + 2 × 96,66; brinde e frete zero saem
})
test('normalizeCode', () => {
  assert.equal(normalizeCode('  sorteio-natal '), 'SORTEIO-NATAL')
  assert.equal(normalizeCode('a b'), null)
  assert.equal(normalizeCode('ab'), null)
  assert.equal(normalizeCode('a_b'), null)
  assert.equal(normalizeCode('a'.repeat(31)), null)
  assert.equal(normalizeCode('a'.repeat(30)), 'A'.repeat(30))
})
test('sobra de centavos não passa do valor da linha e o Mercado Pago fecha o total', () => {
  const lines = ['a', 'b', 'c'].map(key => ({ key, productId: key, name: key, quantity: 1, unitCents: 1_667 }))
  const r = applyCoupon({ kind: 'cart', valueType: 'fixed', value: 5_000, productIds: [], includesShipping: false }, lines, 0)
  assert.equal(Object.values(r.lineDiscounts).reduce((a, b) => a + b, 0), 5_000)
  assert.ok(Object.values(r.lineDiscounts).every(c => c <= 1_667))
  const items = mercadoPagoItems(lines.map(l => ({ title: l.key, quantity: 1, unitCents: 1_667, discountCents: r.lineDiscounts[l.key] ?? 0 })), { title: 'Frete', cents: 0 })
  assert.equal(items.reduce((t, i) => t + Math.round(Number(i.unit_price) * 100) * i.quantity, 0), 1)
})
test('cupom de 100% zera todas as linhas', () => {
  const lines = ['a', 'b', 'c'].map(key => ({ key, productId: key, name: key, quantity: 1, unitCents: 1_667 }))
  const r = applyCoupon({ kind: 'cart', valueType: 'percent', value: 100, productIds: [], includesShipping: false }, lines, 0)
  assert.deepEqual(r.lineDiscounts, { a: 1_667, b: 1_667, c: 1_667 })
})
test('checkout sem discount (bundle antigo) vale 0; inválido segue recusado', async () => {
  const id = '11111111-1111-4111-8111-111111111111'
  const base = { action: 'checkout', accountId: id, orderId: id, addressId: id, service: 'PAC', subtotal: 1000, freight: 500, postalCode: '02378120',
    cpf: '529.982.247-25', phone: '(11) 96446-7000', lines: [{ productId: '7', optionId: null, quantity: 1 }] }
  const read = body => readAction(new Request('http://x.test/api/loja', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }))
  assert.equal((await read(base)).discount, 0)
  await assert.rejects(read({ ...base, discount: -1 }))
  await assert.rejects(read({ ...base, discount: 1.5 }))
})

test('cupom de carrinho com frete soma a porcentagem e o frete grátis', () => {
  const r = applyCoupon({ kind: 'cart', valueType: 'percent', value: 5, productIds: [], includesShipping: true },
    [{ key: 'a', productId: 'a', name: 'A', quantity: 2, unitCents: 10_000 }], 2_500)
  assert.deepEqual([r.productsDiscountCents, r.freightDiscountCents, r.discountCents], [1_000, 2_500, 3_500])
})
