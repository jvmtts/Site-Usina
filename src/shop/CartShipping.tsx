import { useCallback, useEffect, useState } from 'react'
import { MapPin, Truck } from 'lucide-react'
import { formatCatalogPrice } from '../catalog/formatCatalogPrice'
import { cheapestOption, formatPostalCode, quoteLifetime, reusableShipping, validShippingQuote } from './checkout'
import type { ShippingDraft, ShippingOption, ShippingQuote } from './checkout'
import type { CartLine } from './types'

type QuoteResult = { key: string; quote: ShippingQuote; expiresAt: number }
  | { key: string; error: string; retryable: boolean }

export function useShipping(postalCode: string, lines: CartLine[], enabled: boolean, cartKey: string,
  draft: ShippingDraft | undefined, onSave: (draft: ShippingDraft) => void) {
  const [result, setResult] = useState<QuoteResult>()
  const [attempt, setAttempt] = useState(0)
  const validCep = enabled && /^\d{8}$/.test(postalCode)
  const payload = validCep ? JSON.stringify({ postalCode, lines }) : ''
  const requestKey = payload ? JSON.stringify([postalCode, cartKey, attempt]) : ''
  const preferred = draft?.cartKey === cartKey ? draft.service : undefined
  const cached = requestKey ? reusableShipping(draft, cartKey, postalCode) : undefined
  const current = requestKey && result?.key === requestKey ? result : undefined
  const fetched = current && 'quote' in current && current.expiresAt > Date.now() ? current : undefined
  const active = cached ?? fetched
  const error = current && 'error' in current ? current : undefined
  const pending = Boolean(requestKey && !active && !error)

  const remember = useCallback((quote: ShippingQuote, service: ShippingOption['service'], expiresAt: number) => {
    onSave({ cartKey, service, quote, expiresAt })
  }, [cartKey, onSave])

  useEffect(() => {
    if (!pending) return
    const controller = new AbortController()
    const timer = window.setTimeout(async () => {
      try {
        const response = await fetch('/api/frete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: payload,
          signal: controller.signal,
        })
        const data = await response.json()
        if (controller.signal.aborted) return
        if (!response.ok) {
          setResult({ key: requestKey,
            error: typeof data?.error === 'string' ? data.error : 'Não foi possível consultar o frete.',
            retryable: response.status >= 500 || response.status === 429,
          })
          return
        }
        if (!validShippingQuote(data, postalCode)) throw new Error('Cotação inválida.')
        const expiresAt = Date.now() + quoteLifetime
        setResult({ key: requestKey, quote: data, expiresAt })
        if (preferred && data.options.some(option => option.service === preferred)) {
          remember(data, preferred, expiresAt)
        }
      } catch {
        if (!controller.signal.aborted) {
          setResult({ key: requestKey, error: 'Não foi possível consultar o frete. Tente novamente.', retryable: true })
        }
      }
    }, 300)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [pending, payload, postalCode, requestKey, preferred, remember])

  return {
    quote: active?.quote,
    // Nothing chosen yet: the cheapest option comes marked, so the total shows right away.
    selected: active && (active.quote.options.find(option => option.service === preferred) ?? cheapestOption(active.quote.options)),
    pending,
    error: error?.error,
    retry: error?.retryable ? () => setAttempt(value => value + 1) : undefined,
    select: (service: ShippingOption['service']) => {
      if (active) remember(active.quote, service, active.expiresAt)
    },
  }
}

function deliveryWindow(option: ShippingOption) {
  return option.businessDays === 1 ? '1 dia útil após a postagem' : option.businessDays + ' dias úteis após a postagem'
}

export function CartShipping({ postalCode, editable, onPostalCode, shipping }: {
  postalCode: string
  editable: boolean
  onPostalCode: (value: string) => void
  shipping: ReturnType<typeof useShipping>
}) {
  const [editingService, setEditingService] = useState(false)
  const compact = !editable && !editingService && shipping.selected
  return (
    <section className="shop-shipping" aria-label="Entrega pelos Correios">
      {editable && (
        <label className="shop-shipping-cep">
          <span><MapPin size={16} aria-hidden="true" /> CEP de entrega</span>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="postal-code"
            placeholder="00000-000"
            value={formatPostalCode(postalCode)}
            onChange={event => onPostalCode(event.target.value.replace(/\D/g, '').slice(0, 8))}
          />
        </label>
      )}
      {shipping.pending && <p className="shop-summary-note" role="status">Consultando os Correios…</p>}
      {shipping.error && (
        <div className="shop-shipping-error">
          <p role="alert">{shipping.error}</p>
          {shipping.retry && <button type="button" onClick={shipping.retry}>Consultar novamente</button>}
        </div>
      )}
      {compact && (
        <div className="shop-shipping-selected">
          <Truck size={18} aria-hidden="true" />
          <div><strong>{compact.service}</strong><small>{deliveryWindow(compact)}</small></div>
          {(shipping.quote?.options.length ?? 0) > 1 &&
            <button type="button" onClick={() => setEditingService(true)}>Alterar frete</button>}
        </div>
      )}
      {shipping.quote && !compact && (
        <fieldset className="shop-shipping-options">
          <legend>Opções dos Correios</legend>
          {shipping.quote.options.map(option => (
            <label key={option.service}>
              <input
                type="radio"
                name="shipping-service"
                checked={shipping.selected?.service === option.service}
                onChange={() => shipping.select(option.service)}
              />
              <span><strong>{option.service}</strong><small>{deliveryWindow(option)}</small></span>
              <strong>{formatCatalogPrice(option.amountCents / 100)}</strong>
            </label>
          ))}
          {!editable && editingService && (
            <button type="button" className="shop-shipping-change" onClick={() => setEditingService(false)}>Usar {shipping.selected?.service}</button>
          )}
        </fieldset>
      )}
      {shipping.quote?.reference && <p className="shop-summary-note">Estimativa com medidas de referência.</p>}
      {shipping.quote && shipping.quote.volumes > 1 && (
        <p className="shop-summary-note">Cotação para {shipping.quote.volumes} volumes separados.</p>
      )}
    </section>
  )
}
