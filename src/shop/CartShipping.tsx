import { useEffect, useState } from 'react'
import { MapPin } from 'lucide-react'
import { formatCatalogPrice } from '../catalog/formatCatalogPrice'
import type { CartLine } from './types'

type Option = { service: 'PAC' | 'SEDEX'; amountCents: number; businessDays: number }
type Quote = { volumes: number; options: Option[]; reference?: boolean }
type QuoteResult = { key: string; quote: Quote } | { key: string; error: string; retryable: boolean }

export function useShipping(postalCode: string, lines: CartLine[], enabled: boolean, shippingSpec: string) {
  const [result, setResult] = useState<QuoteResult>()
  const [choice, setChoice] = useState<{ key: string; service: Option['service'] }>()
  const [attempt, setAttempt] = useState(0)
  const payload = enabled && /^\d{8}$/.test(postalCode) ? JSON.stringify({ postalCode, lines }) : ''
  const key = payload && payload + '/' + shippingSpec
  const requestKey = key ? key + '/' + attempt : ''

  useEffect(() => {
    if (!requestKey) return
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
        if (response.ok) {
          setResult({ key: requestKey, quote: data })
        } else {
          setResult({ key: requestKey,
            error: data.error || 'Não foi possível consultar o frete.',
            retryable: response.status >= 500 || response.status === 429,
          })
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
  }, [payload, requestKey])

  const current = requestKey && result?.key === requestKey ? result : undefined
  const quote = current && 'quote' in current ? current.quote : undefined
  const selected = choice?.key === key ? quote?.options.find(option => option.service === choice.service) : undefined
  return {
    quote,
    selected,
    pending: Boolean(requestKey && !current),
    error: current && 'error' in current ? current.error : undefined,
    retry: current && 'retryable' in current && current.retryable ? () => setAttempt(value => value + 1) : undefined,
    select: (service: Option['service']) => setChoice({ key, service }),
  }
}

export function CartShipping({ postalCode, editable, onPostalCode, shipping }: {
  postalCode: string
  editable: boolean
  onPostalCode: (value: string) => void
  shipping: ReturnType<typeof useShipping>
}) {
  const formatted = postalCode.length > 5 ? postalCode.slice(0, 5) + '-' + postalCode.slice(5) : postalCode
  return (
    <section className="shop-shipping" aria-label="Entrega pelos Correios">
      {editable ? (
        <label className="shop-shipping-cep">
          <span><MapPin size={16} aria-hidden="true" /> CEP de entrega</span>
          <input
            type="text"
            inputMode="numeric"
            autoComplete="postal-code"
            placeholder="00000-000"
            value={formatted}
            onChange={event => onPostalCode(event.target.value.replace(/\D/g, '').slice(0, 8))}
          />
        </label>
      ) : formatted && <p className="shop-shipping-destination">Entrega para o CEP {formatted}</p>}
      {shipping.pending && <p className="shop-summary-note" role="status">Consultando os Correios…</p>}
      {shipping.error && (
        <div className="shop-shipping-error">
          <p role="alert">{shipping.error}</p>
          {shipping.retry && <button type="button" onClick={shipping.retry}>Consultar novamente</button>}
        </div>
      )}
      {shipping.quote && (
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
              <span><strong>{option.service}</strong>
                <small>{option.businessDays === 1 ? '1 dia útil' : option.businessDays + ' dias úteis'} após a postagem</small>
              </span>
              <strong>{formatCatalogPrice(option.amountCents / 100)}</strong>
            </label>
          ))}
          {shipping.quote.reference && <p className="shop-summary-note">Estimativa com medidas de referência.</p>}
          {shipping.quote.volumes > 1 && (
            <p className="shop-summary-note">Cotação para {shipping.quote.volumes} volumes separados.</p>
          )}
        </fieldset>
      )}
    </section>
  )
}
