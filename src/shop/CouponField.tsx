import { useState } from 'react'
import { TicketPercent } from 'lucide-react'
import type { CouponPreview } from './checkout'

// code: the coupon saved with the cart; result: its preview for the cart on screen (undefined while checking or refused).
// hint: shown while the coupon can't be checked yet (no CPF); Aplicar stays disabled.
// onRetry: offered when the check failed for a reason other than a refusal (network, busy server).
export function CouponField({ code, result, busy, error, onApply, onRemove, onRetry, hint }: {
  code: string | null
  result?: CouponPreview
  busy: boolean
  error: string
  onApply(code: string): void
  onRemove(): void
  onRetry?(): void
  hint?: string
}) {
  const [text, setText] = useState('')
  return (
    <div className="shop-coupon">
      {code ? (
        <div className="shop-coupon-applied">
          <TicketPercent size={18} aria-hidden="true" />
          <span>Cupom <strong>{code}</strong>
            {!result && !error && !hint && <small role="status">Conferindo o cupom…</small>}
          </span>
          <button type="button" disabled={busy} onClick={onRemove}>remover</button>
        </div>
      ) : (
        <form className="shop-coupon-form" onSubmit={event => {
          event.preventDefault()
          if (text.trim() && !hint) onApply(text)
        }}>
          <label htmlFor="shop-coupon-code">Cupom</label>
          <div>
            <input id="shop-coupon-code" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={30}
              value={text} disabled={busy} aria-invalid={Boolean(error)} aria-describedby={error ? 'shop-coupon-error' : hint ? 'shop-coupon-hint' : undefined}
              onChange={event => setText(event.target.value)} />
            <button type="submit" disabled={busy || !text.trim() || Boolean(hint)}>{busy ? 'Aplicando…' : 'Aplicar'}</button>
          </div>
        </form>
      )}
      {hint && !error && <p id="shop-coupon-hint" className="shop-coupon-hint">{hint}</p>}
      {error && (
        <p id="shop-coupon-error" className="shop-coupon-error" role="alert">{error}
          {onRetry && <> <button type="button" onClick={onRetry}>Tentar de novo</button></>}
        </p>
      )}
    </div>
  )
}
