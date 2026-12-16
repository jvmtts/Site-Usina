import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { X } from 'lucide-react'
import { CartContents } from './CartContents'
import { checkoutPath } from './destinations'

const ease = [0.16, 1, 0.3, 1] as const
// The dark order column of /finalizar: 41% of the screen, the whole width on a phone.
const phone = 740
const stageColor = '#171a15'
const paper = '#f6f6f3'

export default function CartDrawer({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const reduced = useReducedMotion()
  const navigate = useNavigate()
  const { pathname, search } = useLocation()
  // Width the panel grows to before /finalizar takes over; null while it is the plain side cart.
  const [morph, setMorph] = useState<number | null>(null)

  useLayoutEffect(() => {
    const element = dialog.current
    if (!element) return
    const root = document.documentElement
    const overflow = root.style.overflow
    const focused = document.activeElement instanceof HTMLElement ? document.activeElement : null
    element.showModal()
    root.style.overflow = 'hidden'
    closeButton.current?.focus({ preventScroll: true })

    return () => {
      element.close()
      root.style.overflow = overflow
      if (focused?.isConnected) focused.focus({ preventScroll: true })
    }
  }, [])

  // /finalizar closes the drawer once it is on screen (fromDrawer), so the dark panel never blinks away first.
  const arrive = () => navigate(checkoutPath, { state: { fromDrawer: true } })

  function checkout() {
    if (pathname === checkoutPath) {
      if (search) navigate(checkoutPath)
      onClose()
    } else if (reduced) {
      arrive()
    } else {
      setMorph(window.innerWidth <= phone ? window.innerWidth : Math.round(window.innerWidth * 0.41))
    }
  }

  const morphing = morph !== null
  return createPortal((
    <dialog
      ref={dialog}
      id="shop-cart-drawer"
      className="shop-cart-drawer"
      aria-labelledby="shop-cart-drawer-title"
      aria-busy={morphing || undefined}
      onCancel={event => { event.preventDefault(); if (!morphing) onClose() }}
      onClick={event => { if (event.target === event.currentTarget && !morphing) onClose() }}
    >
      <motion.div
        className="shop-cart-shade"
        aria-hidden="true"
        initial={reduced ? false : { opacity: 0 }}
        animate={morphing ? { opacity: 1, backgroundColor: paper } : { opacity: 1 }}
        exit={morphing ? { opacity: 1, transition: { duration: 0 } } : { opacity: 0 }}
        transition={{ duration: reduced ? 0 : morphing ? 0.75 : 0.23, ease }}
      />
      <motion.div
        className="shop-cart-drawer-panel"
        data-morphing={morphing || undefined}
        initial={reduced ? false : { x: '-100%' }}
        animate={morphing ? { x: 0, width: morph, backgroundColor: stageColor } : { x: 0 }}
        exit={morphing ? { opacity: 1, transition: { duration: 0 } } : { x: '-100%' }}
        transition={{ duration: reduced ? 0 : morphing ? 0.75 : 0.36, ease }}
        onAnimationComplete={() => { if (morphing) arrive() }}
      >
        <header className="shop-cart-drawer-header">
          <h2 id="shop-cart-drawer-title">Carrinho</h2>
          <button ref={closeButton} type="button" className="shop-cart-close" aria-label="Fechar carrinho" onClick={onClose}>
            <X size={23} strokeWidth={1.65} aria-hidden="true" />
          </button>
        </header>
        <CartContents onClose={onClose} onCheckout={checkout} />
      </motion.div>
    </dialog>
  ), document.body)
}
