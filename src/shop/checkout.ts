import type { Address } from './types'

export type ShippingOption = { service: 'PAC' | 'SEDEX'; amountCents: number; businessDays: number }
export type ShippingQuote = { postalCode: string; volumes: number; options: ShippingOption[]; reference?: boolean }
export type ShippingDraft = {
  cartKey: string
  service: ShippingOption['service']
  quote: ShippingQuote
  expiresAt: number
}

const storageKey = 'usina.frete.v1'
export const quoteLifetime = 5 * 60_000
// Same limit as server/shop/checkout.mjs: above it the order waits for the team before payment.
export const reviewAboveCents = 300_000

// Answer of the 'coupon' action; with a chosen shipping, discountCents already includes the freight discount.
export type CouponPreview = { code: string; discountCents: number; productsDiscountCents: number; freightDiscountCents: number }

// Server answer for the saved coupon over the cart on screen. refused: the server turned it down (422).
export type CouponCheck = { key: string; result?: CouponPreview; error?: string; refused?: boolean }

// A saved coupon blocks payment until the server answered with a preview or a refusal. Any other failure (network,
// 503, 429) keeps it blocked, so a lost discount never sends the customer to pay full price.
export function couponSettled(code: string | null, check?: CouponCheck) {
  return !code || Boolean(check?.result || check?.refused)
}

export function isCouponRefusal(failure: unknown) {
  return (failure as { status?: number } | null)?.status === 422
}

// Same rule as server/shop/checkout.mjs: the review threshold looks at the total after the discount.
export function cartTotals({ subtotal, freight, coupon }: { subtotal: number; freight?: number; coupon?: CouponPreview | null }) {
  const discount = coupon?.discountCents ?? 0
  const total = subtotal + (freight ?? 0) - discount
  return { discount, total, needsReview: freight !== undefined && total > reviewAboveCents }
}

export function cheapestOption(options: ShippingOption[]) {
  return options.reduce<ShippingOption | undefined>((best, option) => !best || option.amountCents < best.amountCents ? option : best, undefined)
}

export function postalDigits(value: string) {
  return value.replace(/\D/g, '')
}

export function formatPostalCode(value: string) {
  return value.length > 5 ? value.slice(0, 5) + '-' + value.slice(5) : value
}

export function addressForDelivery(addresses: Address[], addressId: string, postalCode?: string) {
  const matching = postalCode ? addresses.filter(address => postalDigits(address.postalCode) === postalCode) : []
  return addresses.find(address => address.id === addressId)
    ?? matching.find(address => address.isDefault)
    ?? matching[0]
    ?? addresses.find(address => address.isDefault)
    ?? addresses[0]
}

export function validShippingQuote(value: unknown, postalCode: string): value is ShippingQuote {
  if (!value || typeof value !== 'object') return false
  const quote = value as ShippingQuote
  return quote.postalCode === postalCode && /^\d{8}$/.test(quote.postalCode)
    && Number.isSafeInteger(quote.volumes) && quote.volumes > 0
    && Array.isArray(quote.options) && quote.options.length > 0 && quote.options.length <= 2
    && quote.options.every(option => option && (option.service === 'PAC' || option.service === 'SEDEX')
      && Number.isSafeInteger(option.amountCents) && option.amountCents > 0
      && Number.isInteger(option.businessDays) && option.businessDays >= 0)
}

export function reusableShipping(draft: ShippingDraft | undefined, cartKey: string, postalCode: string, now = Date.now()) {
  if (draft?.cartKey === cartKey && draft.quote.postalCode === postalCode && draft.expiresAt > now
    && draft.quote.options.some(option => option.service === draft.service)) return draft
}

export function readShippingDraft(): ShippingDraft | undefined {
  try {
    const draft: ShippingDraft | null = JSON.parse(window.sessionStorage.getItem(storageKey) ?? 'null')
    if (draft && typeof draft.cartKey === 'string' && Number.isFinite(draft.expiresAt) &&
      validShippingQuote(draft.quote, draft.quote?.postalCode) && draft.quote.options.some(option => option.service === draft.service)) {
      return draft
    }
  } catch {}
}

export function saveShippingDraft(draft: ShippingDraft | undefined) {
  try {
    if (draft) window.sessionStorage.setItem(storageKey, JSON.stringify(draft))
    else window.sessionStorage.removeItem(storageKey)
  } catch {}
}
