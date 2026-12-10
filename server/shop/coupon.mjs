// Pure discount math for coupons; the checkout server and the cart preview both call it.

export function normalizeCode(text) {
  const code = String(text ?? '').trim().toUpperCase()
  return /^[A-Z0-9-]{3,30}$/.test(code) ? code : null
}

const amountOff = (coupon, base) =>
  Math.min(base, coupon.valueType === 'percent' ? Math.round(base * coupon.value / 100) : coupon.value)

// Splits `total` across lines in proportion to their value (floor); leftover cents go one at a time
// to the priciest lines that still have room, so no share ever exceeds its line.
function spread(lines, total) {
  const values = lines.map(l => l.unitCents * l.quantity)
  const base = values.reduce((a, b) => a + b, 0)
  const parts = values.map(v => Math.floor(total * v / base))
  const order = values.map((_, i) => i).sort((a, b) => values[b] - values[a] || a - b)
  let left = total - parts.reduce((a, b) => a + b, 0)
  while (left > 0) for (const i of order) if (left > 0 && parts[i] < values[i]) { parts[i]++; left-- }
  return Object.fromEntries(lines.map((l, i) => [l.key, parts[i]]).filter(([, cents]) => cents > 0))
}

export function applyCoupon(coupon, lines, freightCents) {
  let lineDiscounts = {}
  if (coupon.kind === 'cart') {
    const base = lines.reduce((t, l) => t + l.unitCents * l.quantity, 0)
    if (base > 0) lineDiscounts = spread(lines, amountOff(coupon, base))
  } else if (coupon.kind === 'products') {
    const eligible = lines.filter(l => coupon.productIds.includes(l.productId))
    if (!eligible.length) return { refusal: `Este cupom vale para: ${(coupon.productNames ?? []).join(', ')}.` }
    const top = eligible.reduce((a, b) => (b.unitCents > a.unitCents ? b : a))
    const cents = amountOff(coupon, top.unitCents)
    if (cents > 0) lineDiscounts = { [top.key]: cents }
  }
  const productsDiscountCents = Object.values(lineDiscounts).reduce((a, b) => a + b, 0)
  const freightDiscountCents = coupon.kind === 'shipping' || coupon.includesShipping ? freightCents : 0
  return { lineDiscounts, productsDiscountCents, freightDiscountCents, discountCents: productsDiscountCents + freightDiscountCents }
}

const price = cents => (cents / 100).toFixed(2)

// Mercado Pago wants whole-cent unit prices: split a discounted line into two price tiers so the sum is exact.
export function mercadoPagoItems(items, freight) {
  const out = []
  for (const { title, quantity, unitCents, discountCents } of items) {
    const total = unitCents * quantity - discountCents
    if (total <= 0) continue
    const perUnit = Math.floor(total / quantity)
    const extra = total - perUnit * quantity
    if (quantity - extra > 0 && perUnit > 0) out.push({ title, quantity: quantity - extra, unit_price: price(perUnit) })
    if (extra > 0) out.push({ title, quantity: extra, unit_price: price(perUnit + 1) })
  }
  if (freight.cents > 0) out.push({ title: freight.title, quantity: 1, unit_price: price(freight.cents) })
  return out
}
