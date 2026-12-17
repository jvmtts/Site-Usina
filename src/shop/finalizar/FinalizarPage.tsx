import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowLeft, ArrowRight, ShoppingBag } from 'lucide-react'
import { checkoutHref } from '../CartContents'
import { returnKey, returnPlace } from '../destinations'
import { useShop } from '../ShopProvider'
import { AddressSheet } from './AddressSheet'
import { CheckoutDock, CheckoutSteps } from './CheckoutSteps'
import { DeliveryStep } from './DeliveryStep'
import { OrderStage } from './OrderStage'
import { checkoutProgress } from './progress'
import { useCheckout } from './useCheckout'
import { WakeRoute } from './WakeRoute'
import { productData, track } from '../../meta/pixel'
import './finalizar.css'

const ease = [0.16, 1, 0.3, 1] as const

export default function FinalizarPage() {
  const { ready, user, closeCart } = useShop()
  const location = useLocation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const reduce = useReducedMotion()
  const only = params.get('item') ?? undefined
  const fromDrawer = Boolean((location.state as { fromDrawer?: boolean } | null)?.fromDrawer)
  const checkout = useCheckout(only, { mode: 'checkout', coupon: true })
  // InitiateCheckout ao abrir a finalização com itens compráveis, uma vez por visita à página.
  const checkoutTracked = useRef(false)
  useEffect(() => {
    if (checkoutTracked.current || !checkout.buyable.length) return
    checkoutTracked.current = true
    const items = checkout.buyable.reduce((total, line) => total + line.quantity, 0)
    track('InitiateCheckout', productData([...new Set(checkout.buyable.map(line => line.productId))], checkout.subtotal, items))
  }, [checkout.buyable, checkout.subtotal])
  const { address, shipping, cpf, phone, coupon } = checkout
  const buoys = useRef<(HTMLElement | null)[]>([])
  // The address window: the CEP it starts with, or null while closed. fresh: the address just saved.
  const [sheet, setSheet] = useState<string | null>(null)
  const [fresh, setFresh] = useState<string>()
  const autoOpened = useRef(false)
  const [back] = useState(() => {
    try { return returnPlace(window.sessionStorage.getItem(returnKey)) } catch { return returnPlace(null) }
  })

  // The side cart grew into this page: now that it is on screen, drop the drawer and forget the passage,
  // so a reload shows the normal entrance.
  useLayoutEffect(() => {
    if (!fromDrawer) return
    closeCart()
    navigate(location.pathname + location.search, { replace: true, state: null })
  }, [fromDrawer, closeCart, navigate, location.pathname, location.search])

  const progress = checkoutProgress({
    hasAddress: Boolean(address),
    postalCode: checkout.postalCode,
    quoting: shipping.pending,
    shippingError: Boolean(shipping.error),
    hasShipping: Boolean(shipping.selected),
    cpfDigits: cpf.digits,
    cpfTyped: Boolean(cpf.value),
    phoneDigits: phone.digits,
    phoneTyped: Boolean(phone.value),
    couponCode: coupon.code,
    couponSettled: coupon.settled,
    couponApplied: Boolean(coupon.applied),
  })
  // Coupon and payment open once and stay open, even if a field is cleared afterwards.
  const [revealed, setRevealed] = useState(false)
  if (progress.ready && !revealed) setRevealed(true)
  // Let the new buoys open up first, then the jet rides down to payment.
  const [rideDown, setRideDown] = useState(false)
  useEffect(() => {
    if (!revealed) return
    const timer = window.setTimeout(() => setRideDown(true), 900)
    return () => window.clearTimeout(timer)
  }, [revealed])
  const jetStop = progress.jetStop === 3 && !rideDown ? 1 : progress.jetStop

  // A quoted CEP without an address opens the window by itself, once; a freight error keeps it closed.
  const quotedWithoutAddress = ready && !address && checkout.postalCode.length === 8 && Boolean(shipping.selected)
  useEffect(() => {
    if (!quotedWithoutAddress || autoOpened.current) return
    const timer = window.setTimeout(() => {
      autoOpened.current = true
      setSheet(checkout.postalCode)
    }, 650)
    return () => window.clearTimeout(timer)
  }, [quotedWithoutAddress, checkout.postalCode])

  const { chooseAddress } = checkout
  const saved = useCallback((id: string) => {
    chooseAddress(id)
    setFresh(id)
    setSheet(null)
  }, [chooseAddress])

  if (ready && !user) return <Navigate to={'/conta/entrar?voltar=' + encodeURIComponent(checkoutHref(only))} replace />

  const loading = !ready || checkout.status === 'loading'
  if (!loading && !checkout.buyable.length) {
    return (
      <section className="finalizar-empty" aria-labelledby="finalizar-empty-title">
        <ShoppingBag size={34} strokeWidth={1.4} aria-hidden="true" />
        <h1 id="finalizar-empty-title">{checkout.rows.length ? 'Nenhum item disponível para fechar agora' : 'Seu carrinho está vazio'}</h1>
        {checkout.rows.length > 0 && <p>Os itens indisponíveis ficam salvos no carrinho.</p>}
        <Link className="shop-button shop-button-primary" to="/catalogo">Explorar o catálogo <ArrowRight size={18} aria-hidden="true" /></Link>
      </section>
    )
  }

  // Scroll to the step that is missing and put the cursor in its field.
  function focusField(selector: string) {
    const field = document.querySelector<HTMLElement>(selector)
    field?.closest('section')?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
    window.setTimeout(() => field?.focus({ preventScroll: true }), reduce ? 0 : 450)
  }

  function openAddress() {
    autoOpened.current = true
    setSheet(checkout.postalCode.length === 8 ? checkout.postalCode : '')
  }

  function act() {
    if (progress.next === 'cep') focusField('#finalizar-cep')
    else if (progress.next === 'shipping-error') {
      if (shipping.retry) shipping.retry()
      else focusField('#finalizar-cep')
    } else if (progress.next === 'address') openAddress()
    else if (progress.next === 'dados') focusField(cpf.digits ? '#finalizar-phone' : '#finalizar-cpf')
    else if (progress.next === 'pay') void checkout.pay()
  }

  return (
    <div className="finalizar">
      <OrderStage checkout={checkout} loading={loading} back={back} />
      <motion.section className="finalizar-form" aria-labelledby="finalizar-title"
        initial={fromDrawer && !reduce ? { x: 60, opacity: 0 } : false}
        animate={{ x: 0, opacity: 1 }}
        transition={{ duration: 0.8, ease }}>
        <div className="finalizar-form-in">
          <div className="finalizar-form-head">
            {/* On phones the dark column is a collapsed bar, so the way back shows here instead. */}
            <Link className="finalizar-back finalizar-back-phone" to={back.to}><ArrowLeft size={17} aria-hidden="true" />{back.label}</Link>
            <Link className="finalizar-logo" to="/" aria-label="Usina do Jet, ir para o início"><img src="/images/Usina-Logo-Marca.png" alt="" /></Link>
          </div>
          <h1 id="finalizar-title">Finalizar compra</h1>
          <p className="finalizar-lead">Falta pouco para o seu pedido sair daqui.</p>
          {!loading && (
            <CheckoutSteps checkout={checkout} progress={progress} revealed={revealed} buoys={buoys} onAddress={openAddress}
              delivery={<DeliveryStep checkout={checkout} fresh={fresh} onNewAddress={() => { autoOpened.current = true; setSheet('') }} />}>
              <WakeRoute buoys={buoys} count={revealed ? 4 : 2} target={jetStop} />
            </CheckoutSteps>
          )}
        </div>
        {!loading && <CheckoutDock checkout={checkout} progress={progress} onAction={act} />}
      </motion.section>
      <AnimatePresence>
        {sheet !== null && <AddressSheet key="sheet" postalCode={sheet} onSaved={saved} onClose={() => setSheet(null)} />}
      </AnimatePresence>
    </div>
  )
}
