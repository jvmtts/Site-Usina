import { useEffect, useRef, useState, type FormEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Building2, Check, House, LoaderCircle, Search } from 'lucide-react'
import { formatPostalCode, postalDigits } from './checkout'
import { StatePicker } from './StatePicker'
import type { AddressDraft } from './types'

const withoutNumber = 'S/N'
const homes = [
  { id: 'house', label: 'Casa', icon: House },
  { id: 'building', label: 'Prédio ou condomínio', icon: Building2 },
] as const

type Home = typeof homes[number]['id']
type Lookup = 'idle' | 'loading' | 'found' | 'missing' | 'offline'
type ViaCep = { erro?: unknown; logradouro?: string; bairro?: string; localidade?: string; uf?: string }

async function findPostalCode(digits: string, signal: AbortSignal) {
  const response = await fetch('https://viacep.com.br/ws/' + digits + '/json/', { signal })
  if (!response.ok) throw new Error('viacep ' + response.status)
  const data = await response.json() as ViaCep
  return data.erro ? null : data
}

export function AddressForm({ draft, pending, onCancel, onSave, title }: {
  draft: AddressDraft
  title?: string
  pending: boolean
  onCancel: () => void
  onSave: (next: AddressDraft) => void
}) {
  const reduce = useReducedMotion()
  const headline = useRef<HTMLHeadingElement>(null)
  const numberInput = useRef<HTMLInputElement>(null)
  const streetInput = useRef<HTMLInputElement>(null)
  const stateButton = useRef<HTMLButtonElement>(null)
  const [stateMissing, setStateMissing] = useState(false)
  const [settled, setSettled] = useState(Boolean(draft.id || draft.street))
  const [value, setValue] = useState({ ...draft, postalCode: formatPostalCode(postalDigits(draft.postalCode)) })
  const [home, setHome] = useState<Home>(draft.complement ? 'building' : 'house')
  const [noNumber, setNoNumber] = useState(draft.number.toUpperCase() === withoutNumber)
  const [lookup, setLookup] = useState<Lookup>('idle')
  const [filled, setFilled] = useState(0)
  // Editing an address shows everything; a new one opens field by field once the CEP is known.
  const [open, setOpen] = useState(Boolean(draft.id || draft.street))
  const digits = postalDigits(value.postalCode)

  useEffect(() => {
    headline.current?.focus()
  }, [])

  useEffect(() => {
    // A draft that arrives with only the CEP (the checkout window) still looks the street up.
    if (digits.length !== 8 || (digits === postalDigits(draft.postalCode) && draft.street)) return
    const request = new AbortController()
    setLookup('loading')
    findPostalCode(digits, request.signal).then(found => {
      if (!found) {
        setLookup('missing')
        setOpen(true)
        return
      }
      setValue(current => ({
        ...current,
        street: found.logradouro || current.street,
        district: found.bairro || current.district,
        city: found.localidade || current.city,
        state: found.uf || current.state,
      }))
      setLookup('found')
      setFilled(count => count + 1)
      setOpen(true)
      // Small towns share one CEP for every street: then the street still has to be typed.
      window.setTimeout(() => (found.logradouro ? numberInput : streetInput).current?.focus(), reduce ? 0 : 280)
    }).catch(error => {
      if (request.signal.aborted) return
      console.warn('CEP lookup failed', error)
      setLookup('offline')
      setOpen(true)
    })
    return () => request.abort()
  }, [digits, draft.postalCode, draft.street, reduce])

  function set<K extends keyof AddressDraft>(key: K, next: AddressDraft[K]) {
    setValue(current => ({ ...current, [key]: next }))
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!value.state) {
      setStateMissing(true)
      stateButton.current?.focus()
      return
    }
    const clean = (text: string) => text.trim().replace(/\s+/g, ' ')
    onSave({
      ...value,
      label: clean(value.label),
      recipient: clean(value.recipient),
      postalCode: digits,
      street: clean(value.street),
      number: noNumber ? withoutNumber : clean(value.number),
      complement: clean(value.complement),
      district: clean(value.district),
      city: clean(value.city),
      state: value.state.toUpperCase(),
    })
  }

  const building = home === 'building'
  const hint = {
    idle: null,
    loading: <><LoaderCircle className="address-spin" size={14} aria-hidden="true" />Buscando endereço…</>,
    found: <><Check size={14} aria-hidden="true" />Endereço encontrado. Confira e complete abaixo.</>,
    missing: <>Não encontramos esse CEP. Confira os números ou preencha o endereço abaixo.</>,
    offline: <>Não deu para buscar o CEP agora. Preencha o endereço abaixo.</>,
  }[lookup]
  const reveal = reduce
    ? { initial: false as const, animate: { opacity: 1 }, exit: { opacity: 0 } }
    : {
      initial: { opacity: 0, height: 0 },
      animate: { opacity: 1, height: 'auto', transition: { duration: .38, ease: [.22, 1, .36, 1] as const } },
      exit: { opacity: 0, height: 0, transition: { duration: .2 } },
    }

  return (
    <form className="account-address-form" onSubmit={submit} aria-labelledby="account-address-form-title">
      <h2 ref={headline} id="account-address-form-title" tabIndex={-1}>{title ?? (draft.id ? 'Editar endereço' : 'Novo endereço')}</h2>

      <div className="account-address-fields">
        <label className="account-field">Nome do endereço
          <input name="label" required maxLength={60} placeholder="Ex.: Casa, Trabalho" value={value.label}
            onChange={event => set('label', event.target.value)} />
        </label>
        <label className="account-field">Quem vai receber
          <input name="recipient" autoComplete="name" required maxLength={120} value={value.recipient}
            onChange={event => set('recipient', event.target.value)} />
        </label>
        <div className="account-field account-field-full address-postal">
          <label htmlFor="address-postal-code">CEP</label>
          <div className="address-postal-row">
            <span className="address-postal-input" data-state={lookup}>
              <input id="address-postal-code" name="postalCode" inputMode="numeric" autoComplete="postal-code" required
                pattern="[0-9]{5}-[0-9]{3}" maxLength={9} placeholder="00000-000" value={value.postalCode}
                aria-describedby="address-postal-hint"
                onChange={event => set('postalCode', formatPostalCode(postalDigits(event.target.value).slice(0, 8)))} />
              {lookup === 'loading' ? <LoaderCircle className="address-spin" size={18} aria-hidden="true" />
                : lookup === 'found' ? <Check size={18} aria-hidden="true" />
                  : <Search size={18} aria-hidden="true" />}
            </span>
            <a className="address-postal-help" href="https://buscacepinter.correios.com.br/app/endereco/index.php"
              target="_blank" rel="noreferrer">Não sei meu CEP</a>
          </div>
          <small id="address-postal-hint" className="address-postal-hint" data-state={lookup} aria-live="polite">{hint}</small>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div key="rest" className="address-rest" {...reveal}
            // Clip only while it grows, so the state list can overflow afterwards.
            style={{ overflow: settled ? 'visible' : 'hidden' }}
            onAnimationStart={() => setSettled(false)} onAnimationComplete={() => setSettled(true)}>
            <div className="account-address-fields">
              <label className="account-field account-field-full">Rua ou avenida
                <input ref={streetInput} key={'street' + filled} className={filled ? 'address-filled' : undefined}
                  name="street" autoComplete="address-line1" required maxLength={160} value={value.street}
                  onChange={event => set('street', event.target.value)} />
              </label>
              <div className="account-field address-number">
                <label htmlFor="address-number">Número</label>
                <input ref={numberInput} id="address-number" name="number" inputMode="numeric" required={!noNumber}
                  disabled={noNumber} maxLength={32} placeholder={noNumber ? 'Sem número' : 'Ex.: 657'}
                  value={noNumber ? '' : value.number === withoutNumber ? '' : value.number}
                  onChange={event => set('number', event.target.value)} />
                <label className="address-inline-check">
                  <input type="checkbox" checked={noNumber} onChange={event => {
                    setNoNumber(event.target.checked)
                    if (!event.target.checked) window.requestAnimationFrame(() => numberInput.current?.focus())
                  }} />Sem número
                </label>
              </div>
              <label className="account-field">Bairro
                <input key={'district' + filled} className={filled ? 'address-filled' : undefined} name="district"
                  autoComplete="address-level3" required maxLength={100} value={value.district}
                  onChange={event => set('district', event.target.value)} />
              </label>
              <label className="account-field">Cidade
                <input key={'city' + filled} className={filled ? 'address-filled' : undefined} name="city"
                  autoComplete="address-level2" required maxLength={100} value={value.city}
                  onChange={event => set('city', event.target.value)} />
              </label>
              <StatePicker value={value.state} flash={filled > 0} buttonRef={stateButton} invalid={stateMissing}
                onChange={state => { set('state', state); setStateMissing(false) }} />
            </div>

            <fieldset className="address-home">
              <legend>Tipo de endereço</legend>
              <div className="address-home-options">
                {homes.map(option => {
                  const Icon = option.icon
                  const active = home === option.id
                  return (
                    <label key={option.id} className={'address-home-option' + (active ? ' is-active' : '')}>
                      <input type="radio" name="home" value={option.id} checked={active} onChange={() => setHome(option.id)} />
                      {active && <motion.span layoutId="address-home-pill" className="address-home-pill"
                        transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 38 }} />}
                      <Icon size={17} aria-hidden="true" /><span>{option.label}</span>
                    </label>
                  )
                })}
              </div>
            </fieldset>

            <label className={'account-field account-field-full address-complement' + (building ? ' is-required' : '')}>
              <span className="address-complement-label">
                {building ? 'Apartamento, bloco ou torre' : 'Complemento'}
                <em>{building ? 'obrigatório' : 'opcional'}</em>
              </span>
              <input name="complement" autoComplete="address-line2" required={building} maxLength={100}
                placeholder={building ? 'Ex.: Apto 42, Bloco B' : 'Ex.: Casa 2, fundos'} value={value.complement}
                onChange={event => set('complement', event.target.value)} />
              <small>{building
                ? 'Sem o número do apartamento o carteiro pode não conseguir entregar.'
                : 'Use se houver mais de uma casa no mesmo número ou algum ponto de referência.'}</small>
            </label>

            <label className="account-checkbox">
              <input type="checkbox" checked={value.isDefault} onChange={event => set('isDefault', event.target.checked)} />
              Usar como endereço principal
            </label>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="account-form-actions">
        <button className="account-button account-button-primary" disabled={pending || !open}>{pending ? 'Salvando…' : 'Salvar endereço'}</button>
        <button className="account-button account-button-plain" type="button" disabled={pending} onClick={onCancel}>Cancelar</button>
      </div>
    </form>
  )
}
