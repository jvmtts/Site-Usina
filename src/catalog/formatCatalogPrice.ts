import type { Produto } from '../data/produtos'
import { catalogPriceCents } from '../shop/cart-price.mjs'

export function formatCatalogPrice(price: Produto['preco']) {
  return typeof price === 'number'
    ? price.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
    : price?.trim() || 'Preço sob consulta'
}

// Same limit as max_installments in server/shop/checkout.mjs; interest-free is set in the Mercado Pago account.
const installments = 3
// shortcut: assumed R$ 5 minimum per installment, so cheap items promise nothing; adjust if Mercado Pago's rule differs.
const minimumCents = 500

export function installmentText(price: Produto['preco']) {
  const cents = Math.round((catalogPriceCents(price) ?? 0) / installments)
  return cents < minimumCents ? null : `ou ${installments}x de ${formatCatalogPrice(cents / 100)} sem juros`
}
