import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Check, ChevronDown } from 'lucide-react'

const brazilianStates = [
  ['AC', 'Acre'], ['AL', 'Alagoas'], ['AP', 'Amapá'], ['AM', 'Amazonas'], ['BA', 'Bahia'], ['CE', 'Ceará'],
  ['DF', 'Distrito Federal'], ['ES', 'Espírito Santo'], ['GO', 'Goiás'], ['MA', 'Maranhão'], ['MT', 'Mato Grosso'],
  ['MS', 'Mato Grosso do Sul'], ['MG', 'Minas Gerais'], ['PA', 'Pará'], ['PB', 'Paraíba'], ['PR', 'Paraná'],
  ['PE', 'Pernambuco'], ['PI', 'Piauí'], ['RJ', 'Rio de Janeiro'], ['RN', 'Rio Grande do Norte'],
  ['RS', 'Rio Grande do Sul'], ['RO', 'Rondônia'], ['RR', 'Roraima'], ['SC', 'Santa Catarina'], ['SP', 'São Paulo'],
  ['SE', 'Sergipe'], ['TO', 'Tocantins'],
] as const

const plain = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export function StatePicker({ value, onChange, invalid, flash, buttonRef }: {
  value: string
  onChange: (state: string) => void
  invalid: boolean
  flash: boolean
  buttonRef: React.RefObject<HTMLButtonElement | null>
}) {
  const reduce = useReducedMotion()
  const id = useId()
  const box = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const typed = useRef({ text: '', at: 0 })
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const current = brazilianStates.find(([uf]) => uf === value)

  useEffect(() => {
    if (!open) return
    const close = (event: PointerEvent) => {
      if (!box.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [open])

  useEffect(() => {
    if (open) list.current?.children[active]?.scrollIntoView({ block: 'nearest' })
  }, [open, active])

  function show() {
    setActive(Math.max(0, brazilianStates.findIndex(([uf]) => uf === value)))
    setOpen(true)
  }

  function choose(index: number) {
    onChange(brazilianStates[index][0])
    setOpen(false)
    buttonRef.current?.focus()
  }

  // Typing "sa" jumps to Santa Catarina, "sp" to São Paulo: matches the UF or the start of the name.
  function jump(key: string) {
    const now = Date.now()
    typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : '') + plain(key), at: now }
    const text = typed.current.text
    const index = brazilianStates.findIndex(([uf, name]) => plain(uf) === text || plain(name).startsWith(text))
    if (index < 0) return
    setActive(index)
    if (!open) onChange(brazilianStates[index][0])
  }

  function keyDown(event: KeyboardEvent) {
    const last = brazilianStates.length - 1
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!open) return show()
      setActive(index => Math.min(last, Math.max(0, index + (event.key === 'ArrowDown' ? 1 : -1))))
    } else if (event.key === 'Home' || event.key === 'End') {
      if (!open) return
      event.preventDefault()
      setActive(event.key === 'Home' ? 0 : last)
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (open) choose(active)
      else show()
    } else if (event.key === 'Escape' && open) {
      event.preventDefault()
      setOpen(false)
    } else if (event.key === 'Tab') {
      setOpen(false)
    } else if (event.key.length === 1 && /\p{L}/u.test(event.key)) {
      jump(event.key)
    }
  }

  return (
    <div className="account-field state-picker" ref={box}>
      <span id={id + '-label'}>Estado</span>
      <button ref={buttonRef} type="button" key={flash ? 'flash' : 'still'}
        className={'state-picker-button' + (open ? ' is-open' : '') + (flash ? ' address-filled' : '')}
        role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={id + '-list'}
        aria-labelledby={id + '-label ' + id + '-value'} aria-invalid={invalid || undefined}
        aria-activedescendant={open ? id + '-' + active : undefined}
        onClick={() => (open ? setOpen(false) : show())} onKeyDown={keyDown}>
        <span id={id + '-value'} className="state-picker-value">
          {current
            ? <><b>{current[0]}</b><span>{current[1]}</span></>
            : <span className="state-picker-placeholder">Selecione o estado</span>}
        </span>
        <ChevronDown className="state-picker-chevron" size={18} aria-hidden="true" />
      </button>
      <AnimatePresence>
        {open && (
          <motion.ul ref={list} id={id + '-list'} className="state-picker-list" role="listbox" aria-labelledby={id + '-label'}
            initial={reduce ? false : { opacity: 0, y: -6, scale: .98 }}
            animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: .18, ease: [.22, 1, .36, 1] as const } }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4, scale: .98, transition: { duration: .12 } }}>
            {brazilianStates.map(([uf, name], index) => (
              <li key={uf} id={id + '-' + index} role="option" aria-selected={uf === value}
                className={'state-picker-option' + (index === active ? ' is-active' : '') + (uf === value ? ' is-selected' : '')}
                onPointerMove={() => setActive(index)} onPointerDown={event => event.preventDefault()} onClick={() => choose(index)}>
                <b>{uf}</b><span>{name}</span>
                {uf === value && <Check size={16} aria-hidden="true" />}
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
      {invalid && <small className="state-picker-error">Escolha o estado.</small>}
    </div>
  )
}
