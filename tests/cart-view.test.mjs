import assert from 'node:assert/strict'
import test from 'node:test'
import { describeCartLine, readCart, updateCart } from '../src/shop/cart.ts'

const ice = {
  productId: 'colete', optionId: 'ice', quantity: 2,
  snapshot: { name: 'Colete', variant: 'Ice · P', image: '/images/colete-ice.webp' },
}
const product = {
  id: 'colete', nome: 'Colete', disponivel: true, preco: 90,
  imagens: ['/images/colete.webp'],
  opcoesEstoque: [{ id: 'ice', label: 'Ice · P', price: 90, availableQuantity: 1 }],
}

test('preserva dados do item no carrinho local ao recarregar e alterar quantidade', () => {
  const legacy = { productId: 'bone', optionId: null, quantity: 1 }
  const saved = readCart(JSON.stringify([ice, legacy]))
  assert.deepEqual(saved, [ice, legacy])
  assert.deepEqual(updateCart(saved, { ...ice, quantity: 1, snapshot: undefined }), [{ ...ice, quantity: 1 }, legacy])
})

test('mantém nome, variante e foto do item esgotado enquanto o produto exibe outra variante', () => {
  const products = [{ ...product, opcoesEstoque: [{ id: 'blue', label: 'Azul · P', price: 100 }] }]
  const row = describeCartLine(products, ice, 'ready')
  assert.equal(row.availability, 'out-of-stock')
  assert.deepEqual(row.snapshot, ice.snapshot)
})

test('distingue falha temporária do catálogo de esgotamento', () => {
  assert.equal(describeCartLine([], ice, 'loading').availability, 'checking')
  assert.equal(describeCartLine([], ice, 'unavailable').availability, 'catalog-unavailable')
  assert.equal(describeCartLine([], ice, 'ready').availability, 'out-of-stock')
})

test('ajusta a elegibilidade quando estoque ou quantidade mudam', () => {
  const row = describeCartLine([product], ice, 'ready')
  assert.equal(row.availability, 'over-stock')
  assert.equal(row.availableQuantity, 1)
  assert.equal(describeCartLine([product], { ...ice, quantity: 1 }, 'ready').availability, 'ready')
  const products = [{ ...product, opcoesEstoque: [{ ...product.opcoesEstoque[0], availableQuantity: 2 }] }]
  assert.equal(describeCartLine(products, ice, 'ready').availability, 'ready')
})
