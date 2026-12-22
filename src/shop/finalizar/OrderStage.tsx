import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useReducedMotion } from 'framer-motion'
import { ArrowLeft, ChevronDown, Truck } from 'lucide-react'
import { installmentText } from '../../catalog/formatCatalogPrice'
import { CartImage } from '../CartContents'
import { useShop } from '../ShopProvider'
import { arrivalLabel } from './dates'
import { formatMoney } from './progress'
import type { useCheckout } from './useCheckout'

type Checkout = ReturnType<typeof useCheckout>

// Counts the total up or down to its new value (0.7 s, easing out) instead of jumping.
function useCountUp(target: number) {
  const reduce = useReducedMotion()
  const [shown, setShown] = useState(target)
  const from = useRef(target)
  useEffect(() => {
    const start = from.current
    if (start === target || reduce) {
      from.current = target
      setShown(target)
      return
    }
    const t0 = performance.now()
    let frame = 0
    const step = (now: number) => {
      const progress = Math.min(1, (now - t0) / 700)
      const value = Math.round(start + (target - start) * (1 - Math.pow(1 - progress, 3)))
      from.current = value
      setShown(value)
      if (progress < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [target, reduce])
  return shown
}

// Contour lines behind the order, like a nautical chart.
function Topo() {
  return (
    <svg className="finalizar-topo" viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g fill="none" stroke="#ff9a3d" strokeWidth="1.2">
        <path d="M-20 120 C80 80 160 170 260 120 S420 60 460 110" /><path d="M-20 160 C90 120 170 210 270 160 S420 100 460 150" />
        <path d="M-20 205 C100 165 180 255 280 205 S420 145 460 195" /><path d="M-20 520 C70 480 150 570 250 530 S420 470 460 520" />
        <path d="M-20 565 C80 525 160 615 260 575 S420 515 460 565" /><path d="M-20 610 C90 570 170 660 270 620 S420 560 460 610" />
        <path d="M-20 655 C100 615 180 705 280 665 S420 605 460 655" />
      </g>
    </svg>
  )
}

export function OrderStage({ checkout, loading, back }: { checkout: Checkout; loading: boolean; back: { to: string; label: string } }) {
  const { openCart } = useShop()
  const [expanded, setExpanded] = useState(false)
  const { buyable, skipped, subtotal, shipping, postalCode, totals, coupon } = checkout
  const applied = coupon.applied
  const total = useCountUp(totals.total)
  const items = buyable.reduce((sum, line) => sum + line.quantity, 0)
  const selected = shipping.selected
  const freightText = selected ? formatMoney(selected.amountCents)
    : shipping.pending ? 'Calculando…' : postalCode.length === 8 ? 'A calcular' : 'Informe o CEP'

  return (
    <aside className="finalizar-stage" data-expanded={expanded || undefined} aria-labelledby="finalizar-stage-title">
      <Topo />
      <button type="button" className="finalizar-mini" aria-expanded={expanded} aria-controls="finalizar-order"
        onClick={() => setExpanded(open => !open)}>
        <span className="finalizar-mini-stack" aria-hidden="true">
          {buyable.slice(0, 3).map(line => <CartImage key={line.key} image={line.snapshot?.image} soldOut={false} />)}
        </span>
        <span>Seu pedido<br />{items === 1 ? '1 item' : items + ' itens'}</span>
        <b>{formatMoney(total)}</b>
        <ChevronDown size={18} aria-hidden="true" />
      </button>
      <div className="finalizar-stage-top">
        <Link className="finalizar-back finalizar-back-dark" to={back.to}><ArrowLeft size={17} aria-hidden="true" />{back.label}</Link>
        <button type="button" className="finalizar-edit" onClick={openCart}>Editar carrinho</button>
      </div>
      <h2 id="finalizar-stage-title">Seu pedido</h2>
      {loading ? <p role="status">Carregando seu pedido…</p> : (
        <div id="finalizar-order" className="finalizar-order">
          <ul className="finalizar-items">
            {buyable.map(line => (
              <li key={line.key}>
                <CartImage image={line.snapshot?.image} soldOut={false} />
                <span>
                  <strong>{line.snapshot?.name ?? 'Produto'}</strong>
                  {line.snapshot?.variant && <small>{line.snapshot.variant}</small>}
                  <small>{line.quantity === 1 ? '1 unidade' : line.quantity + ' unidades'}</small>
                </span>
                <b>{formatMoney((line.cents ?? 0) * line.quantity)}</b>
              </li>
            ))}
          </ul>
          {skipped > 0 && (
            <p className="finalizar-skipped" role="status">
              {skipped === 1 ? '1 item indisponível fica salvo no carrinho e não entra no pedido.'
                : skipped + ' itens indisponíveis ficam salvos no carrinho e não entram no pedido.'}
            </p>
          )}
          <dl className="finalizar-totals">
            <div><dt>Produtos</dt><dd>{formatMoney(subtotal)}</dd></div>
            <div><dt>Frete</dt><dd className={selected ? undefined : 'finalizar-wait'}>{freightText}</dd></div>
            {applied && (applied.productsDiscountCents > 0 || !applied.freightDiscountCents) && (
              <div className="finalizar-discount"><dt>Cupom {applied.code}</dt>
                <dd>{applied.productsDiscountCents > 0 ? '−' + formatMoney(applied.productsDiscountCents) : 'Frete grátis'}</dd></div>
            )}
            {applied && applied.freightDiscountCents > 0 && (
              <div className="finalizar-discount"><dt>Frete grátis</dt><dd>−{formatMoney(applied.freightDiscountCents)}</dd></div>
            )}
          </dl>
          <div className="finalizar-grand">
            <span>Total</span>
            <div>
              <b>{formatMoney(total)}</b>
              {!totals.needsReview && !totals.free && <small>{installmentText(totals.total / 100)}</small>}
            </div>
          </div>
          {selected && (
            // Keyed by the choice, so the strip flashes once whenever the freight changes.
            <p key={selected.service + postalCode} className="finalizar-arrival">
              <Truck size={22} aria-hidden="true" />
              <span>Chega até <strong>{arrivalLabel(selected.businessDays)}</strong> pelo {selected.service}, se pagar hoje.</span>
            </p>
          )}
        </div>
      )}
    </aside>
  )
}
