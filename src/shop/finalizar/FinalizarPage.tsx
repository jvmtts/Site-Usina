import { useLayoutEffect } from 'react'
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, ShoppingBag } from 'lucide-react'
import { checkoutHref } from '../CartContents'
import { useShop } from '../ShopProvider'
import { useCheckout } from './useCheckout'
import './finalizar.css'

const ease = [0.16, 1, 0.3, 1] as const

export default function FinalizarPage() {
  const { ready, user, openCart, closeCart } = useShop()
  const location = useLocation()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const reduce = useReducedMotion()
  const only = params.get('item') ?? undefined
  const fromDrawer = Boolean((location.state as { fromDrawer?: boolean } | null)?.fromDrawer)
  const checkout = useCheckout(only, { mode: 'checkout', coupon: true })

  // The side cart grew into this page: now that it is on screen, drop the drawer and forget the passage,
  // so a reload shows the normal entrance.
  useLayoutEffect(() => {
    if (!fromDrawer) return
    closeCart()
    navigate(location.pathname + location.search, { replace: true, state: null })
  }, [fromDrawer, closeCart, navigate, location.pathname, location.search])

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

  return (
    <div className="finalizar">
      <aside className="finalizar-stage" aria-labelledby="finalizar-stage-title">
        <div className="finalizar-stage-top">
          <Link className="finalizar-brand" to="/">Usina do Jet</Link>
          <button type="button" className="finalizar-edit" onClick={openCart}>Editar carrinho</button>
        </div>
        <h2 id="finalizar-stage-title">Seu pedido</h2>
        {loading && <p role="status">Carregando seu pedido…</p>}
      </aside>
      <motion.section className="finalizar-form" aria-labelledby="finalizar-title"
        initial={fromDrawer && !reduce ? { x: 60, opacity: 0 } : false}
        animate={{ x: 0, opacity: 1 }}
        transition={{ duration: 0.8, ease }}>
        <h1 id="finalizar-title">Finalizar compra</h1>
      </motion.section>
    </div>
  )
}
