import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { X } from 'lucide-react'
import { AddressForm } from '../AddressForm'
import { useShop } from '../ShopProvider'
import type { AddressDraft } from '../types'
import { newAddressId } from './progress'
import '../account.css'

const ease = [0.16, 1, 0.3, 1] as const
const phone = '(max-width: 760px)'

// The address form in a window over the checkout: centered on a computer, a drawer from the bottom on a phone.
// postalCode: the CEP typed in the delivery step, so the street comes already filled.
export function AddressSheet({ postalCode, onSaved, onClose }: {
  postalCode: string
  onSaved(id: string): void
  onClose(): void
}) {
  const { addresses, action } = useShop()
  const dialog = useRef<HTMLDialogElement>(null)
  const reduce = useReducedMotion()
  const [small] = useState(() => window.matchMedia(phone).matches)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  // Ids before the save; the one that shows up afterwards is the address just created.
  const [before, setBefore] = useState<string[] | null>(null)
  const [draft] = useState<AddressDraft>(() => ({
    label: 'Casa', recipient: '', postalCode, street: '', number: '', complement: '',
    district: '', city: '', state: '', isDefault: addresses.length === 0,
  }))

  useLayoutEffect(() => {
    const element = dialog.current
    if (!element) return
    const root = document.documentElement
    const overflow = root.style.overflow
    const focused = document.activeElement instanceof HTMLElement ? document.activeElement : null
    element.showModal()
    root.style.overflow = 'hidden'
    return () => {
      element.close()
      root.style.overflow = overflow
      if (focused?.isConnected) focused.focus({ preventScroll: true })
    }
  }, [])

  useEffect(() => {
    if (!before) return
    const id = newAddressId(before, addresses)
    if (id) onSaved(id)
  }, [before, addresses, onSaved])

  async function save(next: AddressDraft) {
    if (pending) return
    setPending(true)
    setError('')
    const ids = addresses.map(address => address.id)
    try {
      await action({ action: 'saveAddress', address: next })
      setBefore(ids)
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Não foi possível salvar o endereço.')
    } finally {
      setPending(false)
    }
  }

  const hidden = small ? { y: '100%' } : { x: '-50%', y: '-46%', scale: 0.97, opacity: 0 }
  const shown = small ? { y: 0 } : { x: '-50%', y: '-50%', scale: 1, opacity: 1 }
  return (
    <dialog ref={dialog} className="finalizar-sheet-dialog" aria-label="Para onde enviamos?"
      onCancel={event => { event.preventDefault(); if (!pending) onClose() }}
      onClick={event => { if (event.target === event.currentTarget && !pending) onClose() }}>
      <motion.div className="finalizar-sheet-scrim" aria-hidden="true"
        initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        transition={{ duration: reduce ? 0 : 0.45, ease }} />
      <motion.div className="finalizar-sheet"
        initial={reduce ? false : hidden} animate={shown} exit={reduce ? { opacity: 0 } : hidden}
        transition={{ duration: reduce ? 0 : 0.55, ease }}>
        <button type="button" className="finalizar-sheet-close" aria-label="Fechar" disabled={pending} onClick={onClose}>
          <X size={20} aria-hidden="true" />
        </button>
        <AddressForm draft={draft} pending={pending} title="Para onde enviamos?" onCancel={onClose} onSave={next => void save(next)} />
        {error && <p className="finalizar-sheet-error" role="alert">{error}</p>}
      </motion.div>
    </dialog>
  )
}
