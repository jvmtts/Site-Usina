import assert from 'node:assert/strict'
import test from 'node:test'
import { addressForDelivery, cartTotals, couponSettled, isCouponRefusal, reusableShipping } from '../src/shop/checkout.ts'
import { correiosObjectCode } from '../src/shop/order-tracking.ts'

const quoted = {
  cartKey: 'colete/ice/1',
  service: 'SEDEX',
  expiresAt: 5000,
  quote: { postalCode: '02378120', volumes: 1, options: [{ service: 'SEDEX', amountCents: 2760, businessDays: 1 }] },
}

test('reutiliza a cotação selecionada só se CEP, itens e validade conferirem', () => {
  assert.equal(reusableShipping(quoted, quoted.cartKey, '02378120', 4999), quoted)
  assert.equal(reusableShipping(quoted, quoted.cartKey, '05653070', 4999), undefined)
  assert.equal(reusableShipping(quoted, 'colete/ice/2', '02378120', 4999), undefined)
  assert.equal(reusableShipping(quoted, quoted.cartKey, '02378120', 5000), undefined)
  assert.equal(reusableShipping({ ...quoted, service: 'PAC' }, quoted.cartKey, '02378120', 4999), undefined)
})

test('prioriza um endereço no CEP cotado e respeita a troca de endereço', () => {
  const home = { id: 'home', postalCode: '02378-120', isDefault: false }
  const office = { id: 'office', postalCode: '05653070', isDefault: true }
  const addresses = [office, home]
  assert.equal(addressForDelivery(addresses, '', '02378120'), home)
  assert.equal(addressForDelivery(addresses, 'office', '02378120'), office)
  assert.equal(addressForDelivery(addresses, '', '70160900'), office)
  assert.equal(addressForDelivery([], '', '02378120'), undefined)
})

test('envia para os Correios apenas códigos de objeto no formato aceito', () => {
  assert.equal(correiosObjectCode(' aa 123 456 785 br '), 'AA123456785BR')
  assert.equal(correiosObjectCode('cpf ou observação'), null)
  assert.equal(correiosObjectCode(undefined), null)
})

test('total do carrinho desconta o cupom e a análise usa o total já com desconto', () => {
  const half = { code: 'METADE', discountCents: 200_000, productsDiscountCents: 200_000, freightDiscountCents: 0 }
  assert.deepEqual(cartTotals({ subtotal: 400_000, freight: 2000 }), { discount: 0, total: 402_000, needsReview: true })
  assert.deepEqual(cartTotals({ subtotal: 400_000, freight: 2000, coupon: half }), { discount: 200_000, total: 202_000, needsReview: false })
  assert.deepEqual(cartTotals({ subtotal: 9000, freight: undefined, coupon: null }), { discount: 0, total: 9000, needsReview: false })
  const free = { code: 'TUDO', discountCents: 11_000, productsDiscountCents: 9000, freightDiscountCents: 2000 }
  assert.deepEqual(cartTotals({ subtotal: 9000, freight: 2000, coupon: free }), { discount: 11_000, total: 0, needsReview: false })
})

test('só a recusa do servidor libera o pagamento sem o cupom escolhido', () => {
  const result = { code: 'NATAL', discountCents: 100, productsDiscountCents: 100, freightDiscountCents: 0 }
  assert.equal(couponSettled(null, undefined), true)
  assert.equal(couponSettled('NATAL', undefined), false)
  assert.equal(couponSettled('NATAL', { key: 'k', result }), true)
  assert.equal(couponSettled('NATAL', { key: 'k', error: 'Este cupom esgotou.', refused: true }), true)
  assert.equal(couponSettled('NATAL', { key: 'k', error: 'A conexão falhou. Tente novamente.', refused: false }), false)
  assert.equal(isCouponRefusal(Object.assign(new Error('Cupom não encontrado.'), { status: 422 })), true)
  for (const status of [409, 429, 503, undefined]) {
    assert.equal(isCouponRefusal(Object.assign(new Error('x'), { status })), false)
  }
  assert.equal(isCouponRefusal(new Error('A conexão falhou. Tente novamente.')), false)
})
