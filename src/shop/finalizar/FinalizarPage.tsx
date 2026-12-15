import { useLayoutEffect, useRef, useState } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, ShoppingBag } from 'lucide-react'
import { checkoutHref } from '../CartContents'
import { CartShipping } from '../CartShipping'
import { useShop } from '../ShopProvider'
import { CheckoutDock, CheckoutSteps } from './CheckoutSteps'
import { OrderStage } from './OrderStage'
import { checkoutProgress } from './progress'
import { useCheckout } from './useCheckout'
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
  const { address, shipping, cpf, phone, coupon } = checkout
  const buoys = useRef<(HTMLElement | null)[]>([])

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
    focusField('#finalizar-entrega input')
  }

  function act() {
    if (progress.next === 'cep') focusField('#finalizar-entrega input')
    else if (progress.next === 'shipping-error') {
      if (shipping.retry) shipping.retry()
      else focusField('#finalizar-entrega input')
    } else if (progress.next === 'address') openAddress()
    else if (progress.next === 'dados') focusField(cpf.digits ? '#finalizar-phone' : '#finalizar-cpf')
    else if (progress.next === 'pay') void checkout.pay()
  }

  return (
    <div className="finalizar">
      <OrderStage checkout={checkout} loading={loading} />
      <motion.section className="finalizar-form" aria-labelledby="finalizar-title"
        initial={fromDrawer && !reduce ? { x: 60, opacity: 0 } : false}
        animate={{ x: 0, opacity: 1 }}
        transition={{ duration: 0.8, ease }}>
        <div className="finalizar-form-in">
          <h1 id="finalizar-title">Finalizar compra</h1>
          <p className="finalizar-lead">Falta pouco para o seu pedido sair daqui.</p>
          {!loading && (
            <CheckoutSteps checkout={checkout} progress={progress} revealed={revealed} buoys={buoys} onAddress={openAddress}
              delivery={<CartShipping postalCode={checkout.postalCode} editable={!address} onPostalCode={checkout.setTypedCep} shipping={shipping} />} />
          )}
        </div>
        {!loading && <CheckoutDock checkout={checkout} progress={progress} onAction={act} />}
      </motion.section>
    </div>
  )
}
