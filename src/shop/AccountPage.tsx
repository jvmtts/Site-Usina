import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, Check, Clipboard, ExternalLink, Eye, EyeOff, Heart, LogOut, MapPin, Package, Plus } from 'lucide-react'
import { Link, Navigate, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { useCatalog } from '../catalog/catalogContext'
import { formatCatalogPrice } from '../catalog/formatCatalogPrice'
import { useShop } from './ShopProvider'
import { AddressForm } from './AddressForm'
import { checkoutFromReview, isCheckoutReturn, safeDestination } from './destinations'
import { payDeadline } from './finalizar/dates'
import { correiosObjectCode, orderSteps } from './order-tracking'
import type { Address, AddressDraft, Order } from './types'
import './account.css'

const tabs = [
  { path: '/conta/pedidos', title: 'Meus pedidos', label: 'Pedidos', icon: Package, description: 'Acompanhe pagamento, envio e entrega das suas compras.' },
  { path: '/conta/favoritos', title: 'Favoritos', label: 'Favoritos', icon: Heart, description: 'Produtos que você salvou para ver depois.' },
  { path: '/conta/enderecos', title: 'Meus endereços', label: 'Endereços', icon: MapPin, description: 'Onde entregamos os seus pedidos.' },
] as const
const defaultDestination = tabs[0].path
const loginPath = '/conta/entrar'
const unavailableMessage = 'O acesso à conta está temporariamente indisponível. Tente novamente mais tarde.'
const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const dates = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' })

type AccessMode = 'login' | 'signup' | 'recover'
type ConfirmType = 'email' | 'signup' | 'recovery'

function accessPath(destination: string, recover = false) {
  const params = new URLSearchParams({ voltar: destination })
  if (recover) params.set('modo', 'recuperar')
  return loginPath + '?' + params
}

function failureMessage(error: unknown) {
  return error instanceof Error && error.message
    ? error.message
    : 'Não foi possível concluir. Tente novamente.'
}

function useAccountAction() {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const busy = useRef(false)

  async function run(operation: () => Promise<void>) {
    if (busy.current) return
    busy.current = true
    setPending(true)
    setError('')
    try {
      await operation()
    } catch (error) {
      setError(failureMessage(error))
    } finally {
      busy.current = false
      setPending(false)
    }
  }

  return { pending, error, setError, run }
}

function AccountFeedback({ error, message }: { error: string; message?: string }) {
  if (error) return <p className="account-feedback account-feedback-error" role="alert">{error}</p>
  if (message) return <p className="account-feedback" role="status">{message}</p>
  return null
}

function AccessLayout({ title, children }: { title: string; children: ReactNode }) {
  const headline = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    headline.current?.focus({ preventScroll: true })
  }, [title])

  return (
    <section className="account-access" aria-labelledby="account-access-title">
      <div className="account-access-frame">
        <figure className="account-access-image">
          <figcaption>Expedição Angra × Paraty</figcaption>
        </figure>
        <div className="account-access-panel">
          <div className="account-access-body">
            <Link className="account-back" to="/catalogo"><ArrowLeft size={16} aria-hidden="true" />Voltar ao catálogo</Link>
            <h1 id="account-access-title" ref={headline} tabIndex={-1}>{title}</h1>
            {children}
          </div>
        </div>
      </div>
    </section>
  )
}

function PasswordField({ create = false, disabled = false, label = 'Senha' }: { create?: boolean; disabled?: boolean; label?: string }) {
  const [visible, setVisible] = useState(false)
  const id = useId()
  const hint = id + '-hint'

  return (
    <div className="account-field">
      <label htmlFor={id}>{label}</label>
      <span className="account-password">
        <input id={id} name="password" type={visible ? 'text' : 'password'} required minLength={create ? 8 : undefined}
          maxLength={72} disabled={disabled} autoComplete={create ? 'new-password' : 'current-password'}
          aria-describedby={create ? hint : undefined} />
        <button type="button" className="account-password-toggle" disabled={disabled} aria-label={visible ? 'Ocultar senha' : 'Mostrar senha'}
          onClick={() => setVisible(!visible)}>
          {visible ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
        </button>
      </span>
      {create && <small id={hint}>Use pelo menos 8 caracteres.</small>}
    </div>
  )
}

const accessCopy = {
  login: { title: 'Minha conta', description: 'Acesse seus pedidos, favoritos e endereços.', button: 'Entrar' },
  signup: { title: 'Criar conta', description: 'Use seu e-mail para criar uma conta na Usina do Jet.', button: 'Criar conta' },
  recover: { title: 'Recuperar senha', description: 'Informe o e-mail da sua conta para receber um link de recuperação.', button: 'Enviar link' },
}

function AccessForm({ destination }: { destination: string }) {
  const { action, enabled, googleEnabled, user } = useShop()
  const { search } = useLocation()
  const [mode, setMode] = useState<AccessMode>(() => (
    new URLSearchParams(search).get('modo') === 'recuperar' ? 'recover' : 'login'
  ))
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  // Signup waiting for the e-mail link: where it went and when it may be sent again.
  const [sentTo, setSentTo] = useState('')
  const [resendAt, setResendAt] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const { pending, error, setError, run } = useAccountAction()
  const copy = accessCopy[mode]
  const wait = Math.max(0, Math.ceil((resendAt - now) / 1000))

  useEffect(() => {
    if (!resendAt) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [resendAt])

  function resend() {
    void run(async () => {
      await action({ action: 'resend', email: sentTo })
      setMessage('Enviamos o link de novo para ' + sentTo + '. Não chegou? Olhe a caixa de spam.')
      setResendAt(Date.now() + 60_000)
      setNow(Date.now())
    })
  }
  const showGoogle = enabled && googleEnabled && mode !== 'recover'
  const [googleError, setGoogleError] = useState(() => new URLSearchParams(search).get('google') === 'erro')

  function signInWithGoogle() {
    setGoogleError(false)
    setMessage('')
    void run(async () => {
      const response = await action({ action: 'google', destination })
      if (!response.redirectTo) throw new Error('Não foi possível entrar com o Google. Tente novamente.')
      window.location.assign(response.redirectTo)
    })
  }

  function switchMode(next: AccessMode) {
    setGoogleError(false)
    setMode(next)
    setMessage('')
    setSentTo('')
    setError('')
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!enabled) return
    setGoogleError(false)
    const password = new FormData(event.currentTarget).get('password')
    void run(async () => {
      setMessage('')
      const response = await action({ action: mode, email: email.trim(), ...(mode !== 'recover' ? { password } : {}) })
      if (mode === 'recover') {
        setMessage('Se o e-mail estiver cadastrado, você receberá um link para redefinir sua senha.')
      } else if (mode === 'signup' && response.needsConfirmation) {
        const address = email.trim()
        setMessage('Enviamos um link para ' + address + '. Não chegou? Olhe a caixa de spam.')
        setSentTo(address)
        setResendAt(Date.now() + 60_000)
        setNow(Date.now())
      }
    })
  }

  if (user && !pending && mode !== 'recover') return <Navigate to={destination} replace />

  return (
    <AccessLayout title={copy.title}>
      <p className="account-description">{copy.description}</p>
      <AccountFeedback error={error || (googleError ? 'Não foi possível entrar com o Google. Tente novamente.' : '')} message={message} />
      {sentTo && mode === 'signup' && (
        <button className="account-button account-button-plain account-resend" type="button" disabled={pending || wait > 0} onClick={resend}>
          {wait > 0 ? 'Reenviar e-mail em ' + wait + ' s' : 'Reenviar e-mail'}
        </button>
      )}
      {showGoogle && (
        <div className="account-oauth">
          <button className="account-button account-button-plain account-google" type="button" disabled={pending} onClick={signInWithGoogle}>
            <svg viewBox="0 0 48 48" width="19" height="19" aria-hidden="true">
              <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5Z" />
              <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.24 5.47-4.78 7.15l7.73 6C44.4 38 46.98 31.87 46.98 24.55Z" />
              <path fill="#FBBC05" d="M10.53 28.59a14.42 14.42 0 0 1 0-9.18l-7.98-6.19a24 24 0 0 0 0 21.56l7.98-6.19Z" />
              <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.9-5.83l-7.73-6c-2.15 1.45-4.92 2.3-8.17 2.3-6.26 0-11.57-4.22-13.47-9.88l-7.98 6.19C6.51 42.62 14.62 48 24 48Z" />
            </svg>
            Entrar com Google
          </button>
          <span className="account-oauth-divider">ou use seu e-mail</span>
        </div>
      )}
      <form className="account-form" onSubmit={submit}>
        <label className="account-field">
          <span>E-mail</span>
          <input type="email" name="email" autoComplete={mode === 'login' ? 'username' : 'email'} autoCapitalize="none" required maxLength={254}
            disabled={!enabled} value={email} onChange={event => setEmail(event.target.value)} />
        </label>
        {mode !== 'recover' && <PasswordField key={mode} create={mode === 'signup'} disabled={!enabled} />}
        {mode === 'login' && (
          <button className="account-text-action account-recover" type="button" disabled={pending}
            onClick={() => switchMode('recover')}>Esqueci minha senha</button>
        )}
        {!enabled && <p className="account-availability" role="status">{unavailableMessage}</p>}
        <button className="account-button account-button-primary account-submit" disabled={pending || !enabled}>
          {pending ? 'Aguarde…' : copy.button}<ArrowRight size={18} aria-hidden="true" />
        </button>
      </form>
      <div className="account-access-switch">
        {mode === 'login' ? (
          <>Ainda não tem conta?{' '}
            <button className="account-text-action" type="button" disabled={pending} onClick={() => switchMode('signup')}>
              Criar conta
            </button>
          </>
        ) : (
          <button className="account-text-action" type="button" disabled={pending} onClick={() => switchMode('login')}>
            Voltar para entrar
          </button>
        )}
      </div>
    </AccessLayout>
  )
}

function Confirmation({ destination }: { destination: string }) {
  const { action, enabled } = useShop()
  const { hash } = useLocation()
  const navigate = useNavigate()
  const params = new URLSearchParams(hash.slice(1))
  const tokenHash = params.get('token_hash')
  const validToken = tokenHash && /^[a-z0-9_-]{16,256}$/i.test(tokenHash) ? tokenHash : null
  const type = params.get('type')
  const allowedType: ConfirmType | null = type === 'email' || type === 'signup' || type === 'recovery' ? type : null
  const recovery = allowedType === 'recovery'
  const [recoveryToken, showReset] = useState<string | null>(null)
  const { pending, error, run } = useAccountAction()

  function confirm() {
    if (!enabled || !validToken || !allowedType) return
    if (recovery) {
      showReset(validToken)
      return
    }
    void run(async () => {
      await action({ action: 'confirm', tokenHash: validToken, type: allowedType })
      void navigate(destination, { replace: true })
    })
  }

  function reset(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!enabled || !recoveryToken || validToken !== recoveryToken) return
    const password = new FormData(event.currentTarget).get('password')
    void run(async () => {
      await action({ action: 'reset', tokenHash: recoveryToken, password })
      void navigate(destination, { replace: true })
    })
  }

  if (recovery && recoveryToken && recoveryToken === validToken) {
    return (
      <AccessLayout title="Redefinir senha">
        <p className="account-description">Escolha uma nova senha para a sua conta.</p>
        <form className="account-form" onSubmit={reset}>
          <PasswordField create label="Nova senha" />
          <AccountFeedback error={error} />
          <button className="account-button account-button-primary account-submit" disabled={pending || !enabled}>
            {pending ? 'Aguarde…' : 'Salvar nova senha'}<ArrowRight size={18} aria-hidden="true" />
          </button>
        </form>
        <div className="account-access-switch">
          <Link className="account-text-action" to={accessPath(destination, true)}>Pedir outro link</Link>
        </div>
      </AccessLayout>
    )
  }

  return (
    <AccessLayout title={recovery ? 'Recuperar senha' : 'Confirmar e-mail'}>
      <p className="account-description">
        {!validToken || !allowedType
          ? 'O link está incompleto ou já foi usado. Volte ao acesso da conta para continuar.'
          : recovery ? 'Continue para escolher uma nova senha.' : 'Confirme seu e-mail para acessar sua conta.'}
      </p>
      <AccountFeedback error={error} />
      {!enabled && <p className="account-availability" role="status">{unavailableMessage}</p>}
      {validToken && allowedType && (
        <button className="account-button account-button-primary account-submit" disabled={pending || !enabled} onClick={confirm}>
          {pending ? 'Aguarde…' : recovery ? 'Continuar' : 'Confirmar e-mail'}<ArrowRight size={18} aria-hidden="true" />
        </button>
      )}
      <div className="account-access-switch">
        <Link className="account-text-action" to={accessPath(destination, recovery)}>
          {recovery ? 'Pedir outro link' : 'Voltar para entrar'}
        </Link>
      </div>
    </AccessLayout>
  )
}

function EmptyAccountState({ icon: Icon, title, description, children }: {
  icon: typeof Package
  title: string
  description: string
  children?: ReactNode
}) {
  return (
    <div className="account-empty">
      <Icon size={26} strokeWidth={1.5} aria-hidden="true" />
      <h2>{title}</h2>
      <p>{description}</p>
      {children}
    </div>
  )
}

const orderStatus: Record<Order['status'], string> = {
  review: 'Em análise',
  pending: 'Aguardando pagamento',
  paid: 'Pagamento aprovado',
  preparing: 'Em separação',
  packed: 'Embalado',
  shipped: 'Postado',
  delivered: 'Entregue',
  cancelled: 'Cancelado',
}

function OrderTracking({ order }: { order: Order }) {
  const [feedback, setFeedback] = useState({ code: '', message: '' })
  const code = order.trackingCode?.trim()
  const objectCode = correiosObjectCode(code)
  const displayedCode = objectCode ?? code
  const currentStep = orderSteps.findIndex(step => step.status === order.status)

  async function copyCode() {
    if (!displayedCode) return
    try {
      await navigator.clipboard.writeText(displayedCode)
      setFeedback({ code: displayedCode, message: 'Código copiado.' })
    } catch {
      setFeedback({ code: displayedCode, message: 'Selecione e copie o código acima.' })
    }
  }

  if (order.status === 'cancelled') return null
  if (order.status === 'review') {
    return (
      <>
        <ol className="account-order-progress" aria-label="Andamento da análise">
          {reviewSteps.map((label, index) => (
            <li key={label} aria-current={index === 1 ? 'step' : undefined} data-step={index < 1 ? 'done' : index === 1 ? 'current' : 'waiting'}>
              <span className="account-order-marker" aria-hidden="true">{index < 1 && <Check size={12} />}</span>
              {label}
            </li>
          ))}
        </ol>
        <p className="account-order-note">
          Pedidos acima de R$ 3.000 passam por uma conferência da nossa equipe. Você recebe um e-mail quando o pedido for
          aprovado, e o botão de pagar aparece aqui. Se ele não for conferido em 7 dias, é cancelado.
        </p>
      </>
    )
  }
  if (order.status === 'pending' && order.approvedAt) return <PayApprovedOrder order={order} />
  return (
    <>
      <ol className="account-order-progress" aria-label="Andamento do pedido">
        {orderSteps.map((step, index) => (
          <li key={step.status} aria-current={currentStep === index ? 'step' : undefined}
            data-step={index < currentStep ? 'done' : index === currentStep ? 'current' : 'waiting'}>
            <span className="account-order-marker" aria-hidden="true">{index < currentStep && <Check size={12} />}</span>
            {step.label}
          </li>
        ))}
      </ol>
      {displayedCode ? (
        <div className="account-order-tracking">
          <div>
            <p>Código de rastreio</p>
            <code>{displayedCode}</code>
            {feedback.code === displayedCode && <p role="status">{feedback.message}</p>}
          </div>
          <div className="account-order-tracking-actions">
            <button className="account-button account-button-plain" type="button" onClick={() => void copyCode()}>
              <Clipboard size={16} aria-hidden="true" /> Copiar código
            </button>
            {objectCode && (
              <form action="https://rastreamento.correios.com.br/app/index.php" method="post" target="_blank" rel="noopener noreferrer">
                <input type="hidden" name="objetos" value={objectCode} />
                <button className="account-button account-button-dark" type="submit">
                  Acompanhar nos Correios <ExternalLink size={16} aria-hidden="true" />
                </button>
              </form>
            )}
          </div>
        </div>
      ) : currentStep > -1 && order.status !== 'delivered' && (
        <p>O código de rastreio aparece assim que a equipe registrar a postagem.</p>
      )}
    </>
  )
}

const reviewSteps = ['Enviado', 'Em análise', 'Aprovado', 'Pago']
const awaitingPayment = (order: Order) => order.status === 'pending' && Boolean(order.approvedAt)

function PayApprovedOrder({ order }: { order: Order }) {
  const { action } = useShop()
  const { pending, error, run } = useAccountAction()

  function pay() {
    void run(async () => {
      const result = await action({ action: 'payOrder', orderId: order.id })
      if (!result.redirectTo?.startsWith('https://')) throw new Error('Não foi possível abrir o pagamento. Tente novamente.')
      window.location.assign(result.redirectTo)
    })
  }

  return (
    <div className="account-order-approved">
      <p><Check size={16} aria-hidden="true" /><span>Pedido aprovado pela nossa equipe.{order.approvedAt && <> Pague até <strong>{payDeadline(order.approvedAt)}</strong>.</>}</span></p>
      <button className="account-button account-button-primary" type="button" disabled={pending} onClick={pay}>
        {pending ? 'Abrindo pagamento…' : 'Pagar ' + currency.format(order.total / 100)}<ArrowRight size={17} aria-hidden="true" />
      </button>
      <AccountFeedback error={error} />
    </div>
  )
}

function Orders() {
  const { orders, retryAccount, accountError } = useShop()
  const { pending, run } = useAccountAction()
  const { state } = useLocation()
  const reviewOrder = orders.find(order => order.reference === state?.reviewReference && order.status === 'review')
  const testOrder = orders.find(order => order.reference === state?.simulatedReference && order.reference.startsWith('TESTE-'))
  const confirmedOrder = orders.find(order => order.reference === state?.confirmedReference)

  useEffect(() => { void retryAccount() }, [retryAccount])

  if (!orders.length && !accountError) {
    return (
      <EmptyAccountState icon={Package} title="Você ainda não fez pedidos"
        description="Seus pedidos feitos pelo site aparecerão aqui.">
        <Link className="account-button account-button-dark" to="/catalogo">Explorar catálogo<ArrowRight size={17} aria-hidden="true" /></Link>
      </EmptyAccountState>
    )
  }

  return (
    <>
      {testOrder && <AccountFeedback error="" message={'Pedido ' + testOrder.reference + ' criado. Nenhuma cobrança foi realizada.'} />}
      {confirmedOrder && <AccountFeedback error="" message={'Pedido confirmado: ' + confirmedOrder.reference + '. O cupom cobriu o valor total.'} />}
      {reviewOrder && <AccountFeedback error="" message={'Pedido ' + reviewOrder.reference + ' enviado para análise. Nenhuma cobrança foi feita ainda.'} />}
      <div className="account-order-toolbar">
        <button className="account-text-action" type="button" disabled={pending} onClick={() => void run(retryAccount)}>
          {pending ? 'Atualizando…' : 'Atualizar pedidos'}
        </button>
      </div>
      <AccountFeedback error={accountError} />
      <ul className="account-order-list">
        {[...orders].sort((left, right) => Number(awaitingPayment(right)) - Number(awaitingPayment(left))).map(order => (
          <li className={'account-order' + (awaitingPayment(order) ? ' is-approved' : '')} key={order.id}>
            <div className="account-order-header">
              <div>
                <h2>Pedido {order.reference}</h2>
                {order.reference.startsWith('TESTE-') && <p>Simulação sem cobrança</p>}
                {Number.isFinite(Date.parse(order.createdAt)) && <time dateTime={order.createdAt}>{dates.format(new Date(order.createdAt))}</time>}
              </div>
              <div className="account-order-summary">
                <strong>{currency.format(order.total / 100)}</strong>
                {order.couponCode && <small className="account-order-coupon">Cupom {order.couponCode}
                  {order.discount ? ' · −' + currency.format(order.discount / 100) : ''}</small>}
                <span data-status={order.status === 'pending' && order.approvedAt ? 'approved' : order.status}>
                  {order.status === 'pending' && order.approvedAt ? 'Aprovado · aguardando pagamento' : orderStatus[order.status] ?? 'Status em atualização'}
                </span>
              </div>
            </div>
            <OrderTracking order={order} />
          </li>
        ))}
      </ul>
    </>
  )
}

function Favorites() {
  const { favorites, toggleFavorite } = useShop()
  const { products, status } = useCatalog()
  const { pending, error, run } = useAccountAction()
  if (!favorites.length && !error) {
    return (
      <EmptyAccountState icon={Heart} title="Sua lista de favoritos está vazia"
        description="Toque no coração de um produto para guardar aqui.">
        <Link className="account-button account-button-dark" to="/catalogo">Explorar catálogo<ArrowRight size={17} aria-hidden="true" /></Link>
      </EmptyAccountState>
    )
  }

  return (
    <>
      <AccountFeedback error={error} />
      <ul className="account-favorite-list">
        {favorites.map(id => {
          const product = products.find(item => String(item.id) === id) ?? products.find(item => item.aliases?.includes(id))
          const image = product?.imagens.find(src => src && !src.includes('via.placeholder.com'))
          const name = product?.nome ?? (status === 'loading' ? 'Carregando produto…' : 'Produto indisponível')

          return (
            <li className="account-favorite" key={id}>
              <div className="account-favorite-image">
                {image ? <img src={image} alt="" loading="lazy" /> : <Package size={24} aria-hidden="true" />}
              </div>
              <div>
                <h2>
                  {product?.disponivel ? <Link to={'/catalogo/produto/' + encodeURIComponent(product.id)}>{name}</Link> : name}
                </h2>
                {product?.disponivel ? <p>{formatCatalogPrice(product.preco)}</p> : (
                  status !== 'loading' && <p>{status === 'unavailable' ? 'Catálogo temporariamente indisponível' : 'Fora do catálogo no momento'}</p>
                )}
              </div>
              <button className="account-favorite-remove" type="button" disabled={pending}
                aria-label={'Remover dos favoritos: ' + name} onClick={() => void run(() => toggleFavorite(id))}>
                <Heart size={20} fill="currentColor" aria-hidden="true" />
              </button>
            </li>
          )
        })}
      </ul>
    </>
  )
}

function Addresses({ backTo }: { backTo: string | null }) {
  const { addresses, action } = useShop()
  const [draft, setDraft] = useState<AddressDraft | null>(null)
  const [removeId, setRemoveId] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const { pending, error, setError, run } = useAccountAction()
  const addButton = useRef<HTMLButtonElement>(null)
  const confirmationButton = useRef<HTMLButtonElement>(null)
  const opener = useRef<HTMLButtonElement | null>(null)
  const feedback = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (removeId) confirmationButton.current?.focus({ preventScroll: true })
  }, [removeId])

  useEffect(() => {
    if (error) feedback.current?.focus()
  }, [error])

  function open(next: Address | null, initiator: HTMLButtonElement) {
    opener.current = initiator
    setMessage('')
    setError('')
    setRemoveId(null)
    setDraft(next ?? {
      label: '', recipient: '', postalCode: '', street: '', number: '',
      complement: '', district: '', city: '', state: '', isDefault: !addresses.length,
    })
  }

  function cancelEdit() {
    setDraft(null)
    setError('')
    const origin = opener.current
    window.requestAnimationFrame(() => (origin?.isConnected ? origin : addButton.current)?.focus())
  }

  function save(next: AddressDraft) {
    void run(async () => {
      await action({ action: 'saveAddress', address: next })
      setDraft(null)
      setMessage('Endereço salvo.')
      window.requestAnimationFrame(() => feedback.current?.focus())
    })
  }

  function remove(address: Address) {
    void run(async () => {
      await action({ action: 'removeAddress', id: address.id })
      setRemoveId(null)
      setMessage('Endereço removido.')
      window.requestAnimationFrame(() => feedback.current?.focus())
    })
  }

  function setPrimaryAddress(address: Address) {
    void run(async () => {
      await action({ action: 'saveAddress', address: { ...address, isDefault: true } })
      setMessage('Endereço principal atualizado.')
      window.requestAnimationFrame(() => feedback.current?.focus())
    })
  }

  return (
    <>
      <div className="account-address-toolbar">
        {backTo && <Link className="account-back" to={backTo}><ArrowLeft size={17} aria-hidden="true" />Voltar ao fechamento</Link>}
        <button className="account-button account-button-dark" type="button" ref={addButton} disabled={pending || draft !== null}
          onClick={event => open(null, event.currentTarget)}><Plus size={17} aria-hidden="true" />Adicionar endereço</button>
      </div>
      <div className="account-address-feedback" tabIndex={-1} ref={feedback}>
        <AccountFeedback error={error} message={message} />
      </div>
      {draft && <AddressForm key={draft.id ?? 'new'} draft={draft} pending={pending} onCancel={cancelEdit} onSave={save} />}
      {!addresses.length && !draft && (
        <EmptyAccountState icon={MapPin} title="Nenhum endereço cadastrado"
          description="Salve um endereço para usar nas próximas compras." />
      )}
      {addresses.length > 0 && (
        <ul className="account-address-list">
          {addresses.map(address => (
            <li className="account-address" key={address.id}>
              <div className="account-address-heading">
                <h2>{address.label}</h2>
                {address.isDefault && <span><Check size={15} aria-hidden="true" />Principal</span>}
              </div>
              <p><strong>{address.recipient}</strong></p>
              <p>{address.street}, {address.number}{address.complement ? ' · ' + address.complement : ''}</p>
              <p>{address.district}, {address.city} – {address.state}</p>
              <p>CEP {address.postalCode.replace(/^(\d{5})(\d{3})$/, '$1-$2')}</p>
              {removeId === address.id ? (
                <div className="account-address-actions">
                  <span>Remover este endereço?</span>
                  <button className="account-text-action" type="button" disabled={pending} ref={confirmationButton} onClick={() => remove(address)}>Confirmar remoção</button>
                  <button className="account-text-action" type="button" disabled={pending} onClick={() => {
                    setRemoveId(null)
                    window.requestAnimationFrame(() => document.getElementById('account-remove-' + address.id)?.focus())
                  }}>Cancelar</button>
                </div>
              ) : (
                <div className="account-address-actions">
                  <button className="account-text-action" type="button" disabled={pending || draft !== null}
                    onClick={event => open(address, event.currentTarget)}>Editar</button>
                  {!address.isDefault && (
                    <button className="account-text-action" type="button" disabled={pending || draft !== null}
                      onClick={() => setPrimaryAddress(address)}>Tornar principal</button>
                  )}
                  <button className="account-text-action" type="button" disabled={pending || draft !== null}
                    id={'account-remove-' + address.id}
                    onClick={() => {
                      setMessage('')
                      setError('')
                      setRemoveId(address.id)
                    }}>Remover</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function Profile({ active, backTo }: { active: (typeof tabs)[number]; backTo: string | null }) {
  const { user, action } = useShop()
  const navigate = useNavigate()
  const { pending, error, run } = useAccountAction()
  const headline = useRef<HTMLHeadingElement>(null)
  const reduceMotion = useReducedMotion()
  useEffect(() => {
    headline.current?.focus({ preventScroll: true })
  }, [active])

  function logout() {
    void run(async () => {
      await action({ action: 'logout' })
      void navigate(loginPath, { replace: true })
    })
  }

  return (
    <section className="account-profile" aria-labelledby="account-profile-title">
      <header className="account-profile-head">
        <div className="account-title">
          <h1 id="account-profile-title" ref={headline} tabIndex={-1}>
            {/* Keyed so the title slides in again whenever the tab changes. */}
            <motion.span key={active.path} className="account-title-line"
              initial={reduceMotion ? false : { y: '105%' }} animate={{ y: 0 }}
              transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}>
              {active.title}
            </motion.span>
          </h1>
          <motion.p key={active.path} initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }}
            transition={{ duration: 0.4, delay: 0.12 }}>
            {active.description}
          </motion.p>
        </div>
        <div className="account-identity">
          <span className="account-avatar" aria-hidden="true">{(user?.email ?? '?').charAt(0).toUpperCase()}</span>
          <div className="account-identity-text">
            <span>Minha conta</span>
            <p className="account-email" title={user?.email}>{user?.email}</p>
          </div>
          <button className="account-logout" type="button" disabled={pending} onClick={logout}>
            <LogOut size={17} aria-hidden="true" />{pending ? 'Saindo…' : 'Sair'}
          </button>
        </div>
        <AccountFeedback error={error} />
      </header>
      <div className="account-profile-body">
        <aside className="account-profile-sidebar">
          <nav aria-label="Minha conta">
            {tabs.map(({ icon: Icon, label, path }) => (
              <NavLink to={path} key={path} end>
                {({ isActive }) => (
                  <>
                    {isActive && (
                      <motion.span className="account-tab-indicator" aria-hidden="true"
                        layoutId={reduceMotion ? undefined : 'account-tab-indicator'}
                        transition={{ duration: 0.32, ease: [0.16, 1, 0.3, 1] }} />
                    )}
                    <Icon size={19} strokeWidth={1.7} aria-hidden="true" />{label}
                  </>
                )}
              </NavLink>
            ))}
          </nav>
          <Link className="account-continue" to="/catalogo">Continuar comprando<ArrowRight size={16} aria-hidden="true" /></Link>
        </aside>
        <div className="account-profile-content">
          {active.path === '/conta/pedidos' && <Orders />}
          {active.path === '/conta/favoritos' && <Favorites />}
          {active.path === '/conta/enderecos' && <Addresses backTo={backTo} />}
        </div>
      </div>
    </section>
  )
}

export default function AccountPage() {
  const { pathname, search } = useLocation()
  const { accountError, enabled, ready, retryAccount, user } = useShop()
  const { pending, run } = useAccountAction()
  const returnTo = safeDestination(new URLSearchParams(search).get('voltar'))
  const destination = returnTo ?? defaultDestination
  // Back to the checkout after managing addresses; the former review address counts as the checkout.
  const checkoutBack = isCheckoutReturn(returnTo) ? returnTo : returnTo?.startsWith('/carrinho?') ? checkoutFromReview(returnTo.slice('/carrinho'.length)) : null
  const page = pathname.replace(/\/+$/, '')
  const tab = tabs.find(item => item.path === page)

  if (!ready) {
    return <AccessLayout title="Minha conta"><p className="account-description" role="status">Carregando sua conta…</p></AccessLayout>
  }
  if (page === '/conta/confirmar' && (enabled || !accountError)) return <Confirmation destination={destination} />
  if (accountError) {
    return (
      <AccessLayout title="Minha conta">
        <AccountFeedback error={accountError} />
        <button type="button" className="account-button account-button-primary" disabled={pending} onClick={() => void run(retryAccount)}>
          {pending ? 'Aguarde…' : 'Tentar novamente'}
        </button>
      </AccessLayout>
    )
  }
  if (page === loginPath) return <AccessForm destination={destination} />
  if (!enabled) {
    return <Navigate to={accessPath(tab?.path ?? destination)} replace />
  }
  if (!tab) return <Navigate to={user ? defaultDestination : accessPath(destination)} replace />
  if (!user) return <Navigate to={accessPath(tab.path === '/conta/enderecos' && checkoutBack ? checkoutBack : tab.path)} replace />

  return <Profile active={tab} backTo={checkoutBack} />
}

