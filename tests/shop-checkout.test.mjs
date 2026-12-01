import assert from 'node:assert/strict'
import test from 'node:test'
import { addressForDelivery, reusableShipping } from '../src/shop/checkout.ts'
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
