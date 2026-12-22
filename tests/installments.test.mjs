import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { installmentText } from '../src/catalog/formatCatalogPrice.ts'

const text = price => installmentText(price)?.replace(/\s/g, ' ') ?? null

test('mostra 3x sem juros para preço em número ou texto', () => {
  assert.equal(text(1990), 'ou 3x de R$ 663,33 sem juros')
  assert.equal(text('R$ 1.990,00'), 'ou 3x de R$ 663,33 sem juros')
})

test('não promete parcela sem preço ou em valor muito baixo', () => {
  for (const price of [null, 'Sob consulta', 0, 14]) assert.equal(text(price), null)
})

test('usa o mesmo número de parcelas liberado no Mercado Pago', async () => {
  const checkout = await readFile(new URL('../server/shop/checkout.mjs', import.meta.url), 'utf8')
  assert.equal(checkout.match(/max_installments: (\d+)/)[1], text(1990).match(/(\d+)x/)[1])
})
