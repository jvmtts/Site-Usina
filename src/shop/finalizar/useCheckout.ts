import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useCatalog } from '../../catalog/catalogContext'
import { formatCatalogPrice } from '../../catalog/formatCatalogPrice'
import { company } from '../../config/company'
import { describeCartLine } from '../cart'
import { useShipping } from '../CartShipping'
import { addressForDelivery, cartTotals, couponSettled, formatPostalCode, isCouponRefusal, postalDigits, readShippingDraft, saveShippingDraft } from '../checkout'
import type { CouponCheck, CouponPreview, ShippingDraft } from '../checkout'
import { cleanCpf, cleanPhone, formatCpf, formatPhone } from '../cpf.mjs'
import { useShop } from '../ShopProvider'

type Options = {
  // 'cart': the CEP typed for an estimate wins; 'checkout': the chosen address wins, the typed CEP is only used without one.
  mode: 'cart' | 'checkout'
  shipping?: boolean
  coupon?: boolean
}

// Cart lines, freight, coupon, CPF, phone and the payment start, shared by /carrinho and /finalizar.
// only = one line key: the "Comprar agora" checkout of a single product, leaving the rest of the cart alone.
export function useCheckout(only: string | undefined, { mode, shipping: shippingOn = true, coupon: couponWanted = false }: Options) {
  const { products, status } = useCatalog()
  const { lines, ready, user, syncingCart, addresses, action, canPay = false, cpf: savedCpf, phone: savedPhone, couponCode = null } = useShop()
  const navigate = useNavigate()

  const rows = lines.map(line => describeCartLine(products, line, status)).filter(line => !only || line.key === only)
  const buyable = rows.filter(line => line.availability === 'ready')
  const buyableLines = buyable.map(({ productId, optionId, quantity }) => ({ productId, optionId, quantity }))
  const skipped = status === 'ready' ? rows.length - buyable.length : 0
  const subtotal = buyable.reduce((total, line) => total + (line.cents ?? 0) * line.quantity, 0)
  const eligible = status === 'ready' && !syncingCart && buyable.length > 0
  const cartKey = JSON.stringify([...buyable].sort((left, right) => left.key.localeCompare(right.key)).map(line =>
    [line.key, line.quantity, line.option ? line.option.embalagem : line.product?.embalagem]))

  const [draft, setDraft] = useState(readShippingDraft)
  const quotedCep = draft?.cartKey === cartKey ? draft.quote.postalCode : undefined
  const [addressId, setAddressId] = useState('')
  const [typedCep, setTypedCep] = useState<string>()
  const address = addressForDelivery(addresses, addressId, quotedCep)
  const addressCep = address && postalDigits(address.postalCode)
  const postalCode = (mode === 'checkout' ? addressCep ?? typedCep ?? quotedCep : typedCep ?? quotedCep ?? addressCep) ?? ''
  const rememberShipping = useCallback((next: ShippingDraft) => {
    saveShippingDraft(next)
    setDraft(next)
  }, [])
  const shipping = useShipping(postalCode, buyableLines, eligible && shippingOn && ready, cartKey, draft, rememberShipping)
  const freight = shipping.selected?.amountCents

  const [cpfInput, setCpf] = useState<string>()
  const cpfValue = cpfInput ?? formatCpf(savedCpf)
  const cpfDigits = cleanCpf(cpfValue) ?? ''
  const [phoneInput, setPhone] = useState<string>()
  const phoneValue = phoneInput ?? formatPhone(savedPhone)
  const phoneDigits = cleanPhone(phoneValue) ?? ''

  // The coupon preview belongs to one cart, CPF and chosen shipping; any change asks the server again.
  const [couponCheck, setCouponCheck] = useState<CouponCheck>()
  const [couponBusy, setCouponBusy] = useState(false)
  const [couponError, setCouponError] = useState('')
  const couponOn = Boolean(user && eligible && couponWanted && address)
  const couponKey = (code: string) => JSON.stringify([code, cartKey, cpfDigits, shipping.selected ? [postalCode, shipping.selected.service, freight] : null])
  const couponRequest = (code: string | null) => ({
    action: 'coupon', accountId: user?.id, code, cpf: cpfDigits, lines: buyableLines,
    postalCode: shipping.selected ? postalCode : null, service: shipping.selected?.service ?? null,
  })
  const coupon = couponOn && couponCode && couponCheck?.key === couponKey(couponCode) ? couponCheck : undefined
  // Winner coupons are bound to a CPF, so the preview waits for a valid one.
  const pendingCoupon = couponOn && couponCode && cpfDigits && !coupon ? JSON.stringify([couponKey(couponCode), couponRequest(couponCode)]) : ''
  useEffect(() => {
    if (!pendingCoupon) return
    const [key, request] = JSON.parse(pendingCoupon)
    let live = true
    const timer = window.setTimeout(() => {
      action(request).then(
        result => { if (live) setCouponCheck({ key, result: result as CouponPreview }) },
        failure => { if (live) setCouponCheck({ key, refused: isCouponRefusal(failure),
          error: failure instanceof Error ? failure.message : 'Não foi possível conferir o cupom.' }) },
      )
    }, 300)
    return () => {
      live = false
      window.clearTimeout(timer)
    }
  }, [pendingCoupon, action])

  async function changeCoupon(code: string | null) {
    setCouponBusy(true)
    setCouponError('')
    try {
      const result = await action(couponRequest(code))
      if (result.code) setCouponCheck({ key: couponKey(result.code), result: result as CouponPreview })
    } catch (failure) {
      setCouponError(failure instanceof Error ? failure.message : 'Não foi possível aplicar o cupom.')
    } finally {
      setCouponBusy(false)
    }
  }

  const applied = coupon?.result
  const { discount, total, needsReview } = cartTotals({ subtotal, freight, coupon: applied })
  const free = freight !== undefined && total === 0
  const settled = couponSettled(couponOn ? couponCode : null, coupon) && !couponBusy

  const [paying, setPaying] = useState(false)
  const [error, setError] = useState('')
  const inFlight = useRef(false)
  const simulation = useRef<{ key: string; orderId: string; at: number } | null>(null)
  const canCheckout = Boolean(eligible && user && address && shipping.selected && cpfDigits && phoneDigits && settled)

  async function pay() {
    if (!canCheckout || inFlight.current) return
    const { service, amountCents } = shipping.selected!
    const key = JSON.stringify([user!.id, address!.id, postalCode, cartKey, subtotal, service, amountCents, cpfDigits, phoneDigits, applied?.code, discount])
    inFlight.current = true
    setPaying(true)
    setError('')
    try {
      // Same order on a double click or a quick retry; a fresh one once the Mercado Pago checkout (30 min) may have expired.
      if (simulation.current?.key !== key || Date.now() - simulation.current.at > 25 * 60_000) {
        simulation.current = { key, orderId: crypto.randomUUID(), at: Date.now() }
      }
      const result = await action({
        action: 'checkout', accountId: user!.id, addressId: address!.id, orderId: simulation.current.orderId,
        lines: buyableLines, postalCode, subtotal, service, freight: amountCents, cpf: cpfDigits, phone: phoneDigits,
        discount, couponCode: applied?.code ?? null,
      })
      if (!result.reference) throw new Error('Não foi possível confirmar o pedido. Tente novamente.')
      if (result.review) {
        navigate('/conta/pedidos', { state: { reviewReference: result.reference } })
        return
      }
      if (result.paid) {
        navigate('/conta/pedidos', { state: { confirmedReference: result.reference } })
        return
      }
      if (!result.redirectTo?.startsWith('https://')) throw new Error('Não foi possível abrir o pagamento. Tente novamente.')
      window.location.assign(result.redirectTo)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível concluir o pedido.')
      // The coupon ran out (or changed) since the preview: check it again instead of resending the same discount.
      if (applied && isCouponRefusal(failure)) setCouponCheck(undefined)
    } finally {
      inFlight.current = false
      setPaying(false)
    }
  }

  // Without online payment the order still closes: the team gets the review on WhatsApp.
  const whatsappHref = company.whatsappUrl + '?text=' + encodeURIComponent(['Olá! Quero fechar este pedido pelo site:',
    ...buyable.map(line => `- ${line.quantity}x ${line.snapshot?.name ?? 'Produto'}` + (line.snapshot?.variant ? ` (${line.snapshot.variant})` : '')),
    `Subtotal: ${formatCatalogPrice(subtotal / 100)}`,
    ...(shipping.selected ? [`Frete ${shipping.selected.service}: ${formatCatalogPrice(shipping.selected.amountCents / 100)}`] : []),
    ...(applied ? [`Cupom ${applied.code}: −${formatCatalogPrice(discount / 100)}`] : []),
    ...(address ? [`Entrega: CEP ${formatPostalCode(address.postalCode)}`] : []),
  ].join('\n'))

  return {
    rows, buyable, skipped, subtotal, eligible, cartKey, status,
    address, chooseAddress: setAddressId, postalCode, typedCep: typedCep ?? quotedCep ?? '', setTypedCep,
    shipping, freight,
    cpf: { value: cpfValue, digits: cpfDigits, set: (value: string) => setCpf(formatCpf(value)) },
    phone: { value: phoneValue, digits: phoneDigits, set: (value: string) => setPhone(formatPhone(value)) },
    coupon: {
      code: couponOn ? couponCode : null, applied, busy: couponBusy, error: couponError || coupon?.error || '', settled,
      enabled: couponOn, apply: (code: string) => void changeCoupon(code), remove: () => void changeCoupon(null),
      retry: coupon?.error && !coupon.refused ? () => setCouponCheck(undefined) : undefined,
    },
    totals: { discount, total, needsReview, free },
    canPay, canCheckout, whatsappHref, paying, error, setError, pay,
  }
}
