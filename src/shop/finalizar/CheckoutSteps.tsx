import { useRef, type InputHTMLAttributes, type ReactNode, type RefObject } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, CreditCard, Lock, RotateCcw } from 'lucide-react'
import { CouponField } from '../CouponField'
import { arrivalLabel } from './dates'
import { actionLabel, type Progress, type StepState } from './progress'
import type { useCheckout } from './useCheckout'

type Checkout = ReturnType<typeof useCheckout>
const reviewNote = 'Pedidos acima de R$ 3.000 passam por uma conferência da nossa equipe. Entramos em contato e, depois da aprovação, você paga em Meus pedidos.'
const freeNote = 'O cupom cobre o valor total: o pedido é confirmado sem pagamento.'

function NeedLine({ tone, children }: { tone?: 'todo' | 'ok'; children: ReactNode }) {
  return <p className={'finalizar-need' + (tone ? ' ' + tone : '')}><span key={String(children)}>{children}</span></p>
}

function Buoy({ number, buoys }: { number: number; buoys: RefObject<(HTMLElement | null)[]> }) {
  return (
    <div className="finalizar-buoy" aria-hidden="true" ref={element => { buoys.current[number - 1] = element }}>
      <span>{number}</span>
      <svg viewBox="0 0 16 16"><path d="M3 8.5l3.2 3L13 4.5" /></svg>
    </div>
  )
}

function Step({ id, number, state, title, buoys, reveal, shown, children }: {
  id: string; number: number; state: StepState; title: ReactNode; buoys: RefObject<(HTMLElement | null)[]>
  reveal?: boolean; shown?: boolean; children: ReactNode
}) {
  const body = <><Buoy number={number} buoys={buoys} /><h2>{title}</h2>{children}</>
  return (
    <section id={'finalizar-' + id} data-sec={id} data-state={state === 'locked' ? 'upcoming' : state}
      className={'finalizar-sec' + (reveal ? ' reveal' : '') + (shown ? ' shown' : '')}
      aria-labelledby={'finalizar-' + id + '-title'} inert={reveal && !shown ? true : undefined}>
      {reveal ? <div className="finalizar-sec-in">{body}</div> : body}
    </section>
  )
}

export function Field({ label, hint, tone, ...input }: { label: string; hint: string; tone?: 'ok' | 'bad' }
  & InputHTMLAttributes<HTMLInputElement>) {
  const hintId = input.id + '-hint'
  return (
    <label className={'finalizar-field' + (tone ? ' ' + tone : '')}>
      <span>{label}</span>
      <input {...input} aria-invalid={tone === 'bad' || undefined} aria-describedby={hintId} />
      <small id={hintId}>{hint}</small>
    </label>
  )
}

const maskCpf = (value: string) => value.replace(/^(\d{3})\.\d{3}\.\d{3}/, '$1.***.***')

export function CheckoutSteps({ checkout, progress, revealed, delivery, buoys, onAddress, children }: {
  checkout: Checkout; progress: Progress; revealed: boolean; delivery: ReactNode
  buoys: RefObject<(HTMLElement | null)[]>; onAddress(): void; children?: ReactNode
}) {
  const { address, shipping, cpf, phone, coupon, totals } = checkout
  const selected = shipping.selected
  const cpfComplete = cpf.value.replace(/\D/g, '').length === 11
  const phoneComplete = phone.value.replace(/\D/g, '').length >= 10
  const locked = progress.dados === 'locked'

  const entregaLine = progress.entrega === 'done' && address && selected
    ? <NeedLine tone="ok">{address.street}, {address.number}{address.complement ? ', ' + address.complement : ''} · {selected.service}, chega até {arrivalLabel(selected.businessDays)}</NeedLine>
    : progress.next === 'cep' ? <NeedLine>Para onde vamos enviar?</NeedLine>
    : shipping.pending ? <NeedLine>Calculando o frete…</NeedLine>
    : shipping.error ? <NeedLine tone="todo">Falta: <strong>frete</strong></NeedLine>
    : !address ? <NeedLine tone="todo">Falta: <strong>cadastrar o endereço</strong></NeedLine>
    : <NeedLine>Escolha o frete.</NeedLine>

  const dadosLine = locked ? <NeedLine>Libera depois do endereço.</NeedLine>
    : progress.dados === 'done' ? <NeedLine tone="ok">CPF {maskCpf(cpf.value)} · {phone.value}</NeedLine>
    : cpf.value || phone.value ? <NeedLine tone="todo">Falta: <strong>{progress.missing || [!cpf.digits && 'CPF', !phone.digits && 'celular'].filter(Boolean).join(' e ')}</strong></NeedLine>
    : <NeedLine>Para a nota fiscal e para avisar sobre a entrega.</NeedLine>

  return (
    <div className="finalizar-route">
      {children}
      <Step id="entrega" number={1} state={progress.entrega} buoys={buoys} title={<span id="finalizar-entrega-title">Entrega</span>}>
        {entregaLine}
        {delivery}
      </Step>
      <Step id="dados" number={2} state={progress.dados} buoys={buoys} title={<span id="finalizar-dados-title">Seus dados</span>}>
        {dadosLine}
        {locked ? (
          <div className="finalizar-locked">
            <Lock size={22} aria-hidden="true" />
            <p>Libera assim que o endereço de entrega estiver cadastrado.</p>
            <button type="button" onClick={onAddress}>Cadastrar endereço</button>
          </div>
        ) : (
          <div className="finalizar-two">
            <Field id="finalizar-cpf" label="CPF" inputMode="numeric" autoComplete="off" placeholder="000.000.000-00" maxLength={14}
              value={cpf.value} onChange={event => cpf.set(event.target.value)} disabled={checkout.paying}
              tone={cpf.digits ? 'ok' : cpfComplete ? 'bad' : undefined}
              hint={cpf.digits ? 'CPF confirmado.' : cpfComplete ? 'Esse CPF não confere. Revise os números.' : 'Vai na nota fiscal.'} />
            <Field id="finalizar-phone" label="Celular com WhatsApp" type="tel" inputMode="tel" autoComplete="tel-national"
              placeholder="(11) 90000-0000" maxLength={15} value={phone.value} onChange={event => phone.set(event.target.value)}
              disabled={checkout.paying} tone={phone.digits ? 'ok' : phoneComplete ? 'bad' : undefined}
              hint={phone.digits ? 'Celular confirmado.' : phoneComplete ? 'Use o DDD e o número.' : 'Só para falar da entrega.'} />
          </div>
        )}
      </Step>
      <Step id="cupom" number={3} state={progress.cupom} buoys={buoys} reveal shown={revealed}
        title={<span id="finalizar-cupom-title">Cupom <small>opcional</small></span>}>
        <NeedLine>Tem um código de desconto? Aplique aqui antes de pagar.</NeedLine>
        {coupon.enabled && (
          <CouponField key={coupon.code} code={coupon.code} result={coupon.applied} busy={coupon.busy} error={coupon.error}
            onApply={coupon.apply} onRemove={coupon.remove} onRetry={coupon.retry} />
        )}
      </Step>
      <Step id="pagar" number={4} state={progress.pagar} buoys={buoys} reveal shown={revealed}
        title={<span id="finalizar-pagar-title">Pagamento</span>}>
        <NeedLine>{totals.needsReview ? reviewNote : totals.free ? freeNote
          : 'Você paga no Mercado Pago e volta para cá com o pedido confirmado.'}</NeedLine>
        <ul className="finalizar-trust">
          <li><Lock size={22} aria-hidden="true" />Pagamento protegido pelo Mercado Pago. A Usina não vê os dados do seu cartão.</li>
          <li><CreditCard size={22} aria-hidden="true" />Pix na hora ou cartão em até 3x sem juros.</li>
          <li><RotateCcw size={22} aria-hidden="true" />Mudou de ideia? Você tem 7 dias para trocar ou devolver.</li>
        </ul>
        <p className="finalizar-terms">
          Ao {totals.needsReview ? 'enviar o pedido' : totals.free ? 'confirmar o pedido' : 'pagar'}, você concorda com
          os <Link to="/termos-de-compra">Termos de compra</Link> e a <Link to="/trocas-e-devolucoes">Política de trocas</Link>.
        </p>
      </Step>
    </div>
  )
}

// The bar at the bottom: what is missing on the left, one button with the next action on the right.
export function CheckoutDock({ checkout, progress, onAction }: { checkout: Checkout; progress: Progress; onAction(): void }) {
  const { totals, paying, canPay } = checkout
  const label = paying ? (totals.needsReview ? 'Enviando pedido…' : totals.free ? 'Confirmando pedido…' : 'Abrindo pagamento…')
    : actionLabel(progress.next, { totalCents: totals.total, needsReview: totals.needsReview, free: totals.free })
  const pay = progress.next === 'pay'
  const waiting = progress.next === 'quoting' || progress.next === 'coupon' || paying
  const first = useRef(label)
  const swap = first.current !== label

  return (
    <div className="finalizar-dock">
      <div className="finalizar-dock-note" aria-live="polite">
        {checkout.error ? <span className="finalizar-dock-error" role="alert">{checkout.error}</span>
          : pay ? <span className="finalizar-lock"><Lock size={17} aria-hidden="true" />{canPay ? 'Pagamento protegido' : 'Fechamos o pedido com você pelo WhatsApp'}</span>
          : progress.missing ? <>Falta: <strong>{progress.missing}</strong></>
          : progress.next === 'quoting' ? 'Consultando os Correios…'
          : progress.next === 'coupon' ? 'Conferindo o cupom…' : null}
      </div>
      {pay && !canPay ? (
        <a className="finalizar-cta pay" href={checkout.whatsappHref} target="_blank" rel="noopener noreferrer">
          <span className="finalizar-cta-label">Finalizar pelo WhatsApp</span><ArrowRight size={18} aria-hidden="true" />
        </a>
      ) : (
        <button type="button" className={'finalizar-cta' + (pay ? ' pay' : '') + (swap ? ' swap' : '')} disabled={waiting} onClick={onAction}>
          <span key={label} className="finalizar-cta-label">{label}</span>
          <ArrowRight size={18} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}

