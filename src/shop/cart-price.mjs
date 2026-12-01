export function catalogPriceCents(price) {
  if (typeof price === 'number' && Number.isFinite(price) && price > 0) {
    const cents = Math.round(price * 100)
    return Number.isSafeInteger(cents) && cents > 0 ? cents : null
  }
  if (typeof price !== 'string') return null
  const amount = price.trim().replace(/^R\$\s*/, '')
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+),\d{2}$/.test(amount)) return null
  const cents = Number(amount.replace(/\D/g, ''))
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null
}
