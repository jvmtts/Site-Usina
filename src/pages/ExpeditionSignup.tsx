import { useState, useRef, useEffect, lazy, Suspense, type CSSProperties } from 'react'
import { Link, useParams } from 'react-router-dom'
import { motion, AnimatePresence, useScroll } from 'framer-motion'
import {
  ArrowLeft, ArrowRight, Plus, Minus, Trash2, Check,
  ChevronDown, Upload, X, AlertCircle
} from 'lucide-react'

import { expeditionPath, REGISTRATION_SECTION_ID } from '../config/routes'
import { getDestination, type Destination, type ExpeditionMode } from '../config/expeditions'
import NotFound from './NotFound'
import { routePath, routeY, type Signature } from '../expeditions/formRoute'
import FormBackdrop from '../expeditions/FormBackdrop'
import UtvTop from '../expeditions/UtvTop'
import TopoLines from '../expeditions/TopoLines'
import ChartGrid from '../expeditions/ChartGrid'
import DashGauges from '../expeditions/DashGauges'
import ValleyFog from '../expeditions/ValleyFog'
import '../expeditions/cinema.css'
import './ExpeditionDestination.css'
import './ExpeditionSignup.css'

const DustEffect = lazy(() => import('../expeditions/DustEffect'))

const protocolRequestKey = (slug: string) => `usina:${slug}:protocolo:solicitacao`
const SUBMISSION_TIMEOUT_MS = 180_000
const REQUEST_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

/* ── Tipos ───────────────────────────────────────────────────────── */
interface Acompanhante {
  nome: string
  rg: string
  idade: string
  tamanhoCamiseta: string
  sexo: string
  whatsapp: string
  email: string
}

interface DadosFormulario {
  tipoInscricao: 'individual' | 'dupla' | ''
  nome: string
  email: string
  whatsapp: string
  nacionalidade: string
  cpf: string
  estadoCivil: string
  rg: string
  orgaoEmissor: string
  tamanhoCamiseta: string
  endereco: string
  numero: string
  complemento: string
  bairro: string
  estado: string
  cep: string
  acompanhante: Acompanhante
  acompanhantesAdicionais: Acompanhante[]
  comoChegou: string
  comoChegouOutro: string
  temVeiculo: 'sim' | 'nao' | ''
  numeroCnh: string
  validadeCnh: string
  modeloVeiculo: string
  anoVeiculo: string
  docCnh: File | null
  docVeiculo: File | null
  tipoLocacao: 'quadriciclo' | 'utv' | 'personalizado' | ''
  qtdQuadriciclos: number
  qtdUtvs: number
  observacaoLocacao: string
  confirmacao: boolean
  // Jet ski (destinos de mar)
  jetDono: 'proprio' | 'terceiro' | ''
  jetTitular: 'pf' | 'pj' | ''
  titularNome: string
  titularDoc: string
  marcaJet: string
  modeloJet: string
  anoJet: string
  inscricaoJet: string
  docJet: File | null
  numeroArrais: string
  validadeArrais: string
  docArrais: File | null
}

type Errors = Record<string, string>

const acompanhanteVazio = (): Acompanhante => ({
  nome: '', rg: '', idade: '', tamanhoCamiseta: '', sexo: '', whatsapp: '', email: '',
})

const initialData: DadosFormulario = {
  tipoInscricao: '',
  nome: '', email: '', whatsapp: '', nacionalidade: 'Brasil',
  cpf: '', estadoCivil: '', rg: '', orgaoEmissor: '', tamanhoCamiseta: '',
  endereco: '', numero: '', complemento: '', bairro: '', estado: '', cep: '',
  acompanhante: acompanhanteVazio(),
  acompanhantesAdicionais: [],
  comoChegou: '', comoChegouOutro: '',
  temVeiculo: '',
  numeroCnh: '', validadeCnh: '', modeloVeiculo: '', anoVeiculo: '',
  docCnh: null, docVeiculo: null,
  tipoLocacao: '', qtdQuadriciclos: 0, qtdUtvs: 0, observacaoLocacao: '',
  jetDono: '', jetTitular: '', titularNome: '', titularDoc: '',
  marcaJet: '', modeloJet: '', anoJet: '', inscricaoJet: '', docJet: null,
  numeroArrais: '', validadeArrais: '', docArrais: null,
  confirmacao: false,
}

/* ── Tamanhos de camiseta disponíveis ──────────────────────────── */
const TAMANHOS_CAMISETA = ['Infantil', 'P', 'M', 'G', 'GG', 'XG']

/* ── Lista de Países (Nacionalidade) com códigos ISO para as bandeiras */
const paises = [
  { nome: 'Brasil', code: 'br' },
  { nome: 'Argentina', code: 'ar' },
  { nome: 'Uruguai', code: 'uy' },
  { nome: 'Paraguai', code: 'py' },
  { nome: 'Chile', code: 'cl' },
  { nome: 'Colômbia', code: 'co' },
  { nome: 'Estados Unidos', code: 'us' },
  { nome: 'Portugal', code: 'pt' },
  { nome: 'Espanha', code: 'es' },
  { nome: 'Itália', code: 'it' },
  { nome: 'França', code: 'fr' },
  { nome: 'Reino Unido', code: 'gb' },
  { nome: 'Canadá', code: 'ca' },
  { nome: 'Japão', code: 'jp' },
  { nome: 'Outro', code: 'un' } // 'un' será tratado para exibir um globo
]

/* ── Lista de Estados brasileiros (UF + nome completo + região, pra
     colorir o "selo" de cada estado e dar uma pista visual a mais) ── */
const estados = [
  { uf: 'AC', nome: 'Acre', regiao: 'norte' },
  { uf: 'AL', nome: 'Alagoas', regiao: 'nordeste' },
  { uf: 'AP', nome: 'Amapá', regiao: 'norte' },
  { uf: 'AM', nome: 'Amazonas', regiao: 'norte' },
  { uf: 'BA', nome: 'Bahia', regiao: 'nordeste' },
  { uf: 'CE', nome: 'Ceará', regiao: 'nordeste' },
  { uf: 'DF', nome: 'Distrito Federal', regiao: 'centro-oeste' },
  { uf: 'ES', nome: 'Espírito Santo', regiao: 'sudeste' },
  { uf: 'GO', nome: 'Goiás', regiao: 'centro-oeste' },
  { uf: 'MA', nome: 'Maranhão', regiao: 'nordeste' },
  { uf: 'MT', nome: 'Mato Grosso', regiao: 'centro-oeste' },
  { uf: 'MS', nome: 'Mato Grosso do Sul', regiao: 'centro-oeste' },
  { uf: 'MG', nome: 'Minas Gerais', regiao: 'sudeste' },
  { uf: 'PA', nome: 'Pará', regiao: 'norte' },
  { uf: 'PB', nome: 'Paraíba', regiao: 'nordeste' },
  { uf: 'PR', nome: 'Paraná', regiao: 'sul' },
  { uf: 'PE', nome: 'Pernambuco', regiao: 'nordeste' },
  { uf: 'PI', nome: 'Piauí', regiao: 'nordeste' },
  { uf: 'RJ', nome: 'Rio de Janeiro', regiao: 'sudeste' },
  { uf: 'RN', nome: 'Rio Grande do Norte', regiao: 'nordeste' },
  { uf: 'RS', nome: 'Rio Grande do Sul', regiao: 'sul' },
  { uf: 'RO', nome: 'Rondônia', regiao: 'norte' },
  { uf: 'RR', nome: 'Roraima', regiao: 'norte' },
  { uf: 'SC', nome: 'Santa Catarina', regiao: 'sul' },
  { uf: 'SP', nome: 'São Paulo', regiao: 'sudeste' },
  { uf: 'SE', nome: 'Sergipe', regiao: 'nordeste' },
  { uf: 'TO', nome: 'Tocantins', regiao: 'norte' },
]

/* ── Validações ──────────────────────────────────────────────────── */
function isValidCPF(cpfRaw: string) {
  const cpf = cpfRaw.replace(/\D/g, '')
  if (cpf.length !== 11) return false
  if (/^(\d)\1{10}$/.test(cpf)) return false
  let sum = 0
  for (let i = 0; i < 9; i++) sum += parseInt(cpf[i]) * (10 - i)
  let rev = 11 - (sum % 11)
  if (rev >= 10) rev = 0
  if (rev !== parseInt(cpf[9])) return false
  sum = 0
  for (let i = 0; i < 10; i++) sum += parseInt(cpf[i]) * (11 - i)
  rev = 11 - (sum % 11)
  if (rev >= 10) rev = 0
  if (rev !== parseInt(cpf[10])) return false
  return true
}

const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
const isValidNomeCompleto = (nome: string) => /^[A-Za-zÀ-ÖØ-öø-ÿ]+(\s[A-Za-zÀ-ÖØ-öø-ÿ]+)+$/.test(nome.trim())

/* ── Estilos base ────────────────────────────────────────────────── */
const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '0.875rem 1rem',
  border: '1.5px solid var(--sg-line)',
  background: 'var(--sg-surface)',
  fontFamily: "'Inter', sans-serif",
  fontSize: '0.9rem',
  color: 'var(--sg-t1)',
  outline: 'none',
  transition: 'border-color 0.2s, box-shadow 0.2s',
  borderRadius: 0,
}

const labelStyle: React.CSSProperties = {
  fontFamily: "'Space Mono', monospace",
  fontSize: '0.6rem',
  fontWeight: 700,
  letterSpacing: '0.15em',
  textTransform: 'uppercase' as const,
  color: 'var(--sg-t2)',
  display: 'block',
  marginBottom: '0.5rem',
}

const errorTextStyle: React.CSSProperties = {
  marginTop: '0.45rem',
  display: 'flex',
  alignItems: 'center',
  gap: '0.35rem',
  fontSize: '0.72rem',
  color: '#ef4444',
  fontFamily: "'Inter', sans-serif",
}

const requiredStar = <span style={{ color: 'var(--accent)' }}>*</span>

/* ── Shake wrapper (usado por Input/Select para indicar erro) ─────── */
function ShakeWrap({ error, shakeNonce, children }: { error?: boolean; shakeNonce?: number; children: React.ReactNode }) {
  return (
    <motion.div
      key={error ? `err-${shakeNonce ?? 0}` : 'ok'}
      animate={error ? { x: [0, -6, 6, -4, 4, 0] } : { x: 0 }}
      transition={{ duration: 0.4 }}
      style={{ position: 'relative', width: '100%' }}
    >
      {children}
    </motion.div>
  )
}

/* ── Componentes de campo ────────────────────────────────────────── */
function Field({ label, required = false, error, fieldRef, children }: {
  label: string; required?: boolean; error?: string; fieldRef?: (el: HTMLDivElement | null) => void; children: React.ReactNode
}) {
  return (
    <div ref={fieldRef} style={{ display: 'flex', flexDirection: 'column' }}>
      <label style={labelStyle}>{label} {required && requiredStar}</label>
      {children}
      <AnimatePresence>
        {error && (
          <motion.span initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} style={errorTextStyle}>
            <AlertCircle size={11} /> {error}
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  )
}

function Input({ value, onChange, placeholder = '', type = 'text', mask, icon, error, shakeNonce }: {
  value: string; onChange: (v: string) => void; placeholder?: string; type?: string;
  mask?: 'whatsapp' | 'cpf' | 'rg' | 'cep' | 'nome' | 'ano' | 'cnh' | 'idade'; icon?: React.ReactNode;
  error?: boolean; shakeNonce?: number
}) {
  const [focused, setFocused] = useState(false)

  const handleChange = (rawValue: string) => {
    if (mask === 'whatsapp') {
      let v = rawValue.replace(/\D/g, '').slice(0, 11)
      if (v.length > 2) v = `(${v.slice(0, 2)}) ${v.slice(2)}`
      if (v.length > 7) v = `${v.slice(0, 10)}-${v.slice(10)}`
      onChange(v)
      return
    }
    if (mask === 'cpf') {
      let v = rawValue.replace(/\D/g, '').slice(0, 11)
      if (v.length > 9) v = `${v.slice(0, 3)}.${v.slice(3, 6)}.${v.slice(6, 9)}-${v.slice(9)}`
      else if (v.length > 6) v = `${v.slice(0, 3)}.${v.slice(3, 6)}.${v.slice(6)}`
      else if (v.length > 3) v = `${v.slice(0, 3)}.${v.slice(3)}`
      onChange(v)
      return
    }
    if (mask === 'rg') {
      let v = rawValue.replace(/[^a-zA-Z0-9]/g, '').slice(0, 9).toUpperCase()
      if (v.length > 8) v = `${v.slice(0, 2)}.${v.slice(2, 5)}.${v.slice(5, 8)}-${v.slice(8)}`
      else if (v.length > 5) v = `${v.slice(0, 2)}.${v.slice(2, 5)}.${v.slice(5)}`
      else if (v.length > 2) v = `${v.slice(0, 2)}.${v.slice(2)}`
      onChange(v)
      return
    }
    if (mask === 'cep') {
      let v = rawValue.replace(/\D/g, '').slice(0, 8)
      if (v.length > 5) v = `${v.slice(0, 5)}-${v.slice(5)}`
      onChange(v)
      return
    }
    if (mask === 'nome') {
      onChange(rawValue.replace(/[^A-Za-zÀ-ÖØ-öø-ÿ\s]/g, ''))
      return
    }
    if (mask === 'ano') {
      onChange(rawValue.replace(/\D/g, '').slice(0, 4))
      return
    }
    if (mask === 'cnh') {
      onChange(rawValue.replace(/\D/g, '').slice(0, 11))
      return
    }
    if (mask === 'idade') {
      onChange(rawValue.replace(/\D/g, '').slice(0, 3))
      return
    }
    onChange(rawValue)
  }

  const borderColor = error ? '#ef4444' : focused ? 'var(--accent)' : 'var(--sg-line)'
  const boxShadow = error ? '0 0 0 3px rgba(239,68,68,0.08)' : focused ? '0 0 0 3px color-mix(in srgb, var(--accent) 8%, transparent)' : 'none'

  return (
    <ShakeWrap error={error} shakeNonce={shakeNonce}>
      {icon && (
        <div style={{
          position: 'absolute', left: '1rem', top: '50%', transform: 'translateY(-50%)',
          display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', zIndex: 10
        }}>
          {icon}
        </div>
      )}
      <input
        type={type} value={value} onChange={e => handleChange(e.target.value)}
        placeholder={placeholder} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        style={{
          ...inputStyle,
          paddingLeft: icon ? '2.5rem' : '1rem',
          borderColor,
          boxShadow,
        }}
      />
    </ShakeWrap>
  )
}

function Select({ value, onChange, options, placeholder = 'Selecione', error, shakeNonce }: {
  value: string; onChange: (v: string) => void; options: string[]; placeholder?: string; error?: boolean; shakeNonce?: number
}) {
  const [isOpen, setIsOpen] = useState(false)
  const [focused, setFocused] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false); setFocused(false)
      }
    }
    document.addEventListener('mousedown', handleOutsideClick)
    return () => document.removeEventListener('mousedown', handleOutsideClick)
  }, [])

  const borderColor = error ? '#ef4444' : (focused || isOpen) ? 'var(--accent)' : 'var(--sg-line)'
  const boxShadow = error ? '0 0 0 3px rgba(239,68,68,0.08)' : (focused || isOpen) ? '0 0 0 3px color-mix(in srgb, var(--accent) 8%, transparent)' : 'none'

  return (
    <ShakeWrap error={error} shakeNonce={shakeNonce}>
      <div ref={containerRef} style={{ position: 'relative', width: '100%' }}>
        <div
          tabIndex={0} onFocus={() => setFocused(true)}
          onBlur={(e) => { if (!containerRef.current?.contains(e.relatedTarget as Node)) { setFocused(false); setIsOpen(false) } }}
          onClick={() => setIsOpen(o => !o)}
          style={{
            ...inputStyle, cursor: 'pointer',
            borderColor, boxShadow,
            color: value ? 'var(--sg-t1)' : 'var(--sg-t2)',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', userSelect: 'none'
          }}
        >
          <span>{value || placeholder}</span>
          <motion.div animate={{ rotate: isOpen ? 180 : 0 }} transition={{ duration: 0.2 }} style={{ display: 'flex', alignItems: 'center' }}>
            <ChevronDown size={14} style={{ color: 'var(--sg-t2)' }} />
          </motion.div>
        </div>

        <AnimatePresence>
          {isOpen && (
            <motion.ul
              initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              style={{
                position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 100, background: 'var(--sg-surface)',
                border: '1.5px solid var(--accent)', borderTop: 'none', margin: 0, padding: 0, listStyle: 'none',
                maxHeight: '210px', overflowY: 'auto', boxShadow: '0 4px 12px var(--sg-line)',
              }}
            >
              {options.map(o => (
                <li key={o} onClick={() => { onChange(o); setIsOpen(false); setFocused(false) }}
                  style={{
                    padding: '0.85rem 1rem', fontSize: '0.85rem', fontFamily: "'Inter', sans-serif",
                    color: 'var(--sg-t1)', cursor: 'pointer', transition: 'background 0.15s, color 0.15s',
                  }}
                  onMouseEnter={e => { e.currentTarget.style.background = 'color-mix(in srgb, var(--accent) 6%, transparent)'; e.currentTarget.style.color = 'var(--accent)' }}
                  onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--sg-t1)' }}
                >
                  {o}
                </li>
              ))}
            </motion.ul>
          )}
        </AnimatePresence>
      </div>
    </ShakeWrap>
  )
}

function CountrySelect({ value, onChange, error, shakeNonce }: { value: string, onChange: (v: string) => void; error?: boolean; shakeNonce?: number }) {
  const [isOpen, setIsOpen] = useState(false)
  const [search, setSearch] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false)
        setSearch('')
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  const filtered = paises.filter(p => p.nome.toLowerCase().includes(search.toLowerCase()))
  const currentCountry = paises.find(p => p.nome === value)
  const borderColor = error ? '#ef4444' : isOpen ? 'var(--accent)' : 'var(--sg-line)'
  const boxShadow = error ? '0 0 0 3px rgba(239,68,68,0.08)' : isOpen ? '0 0 0 3px color-mix(in srgb, var(--accent) 8%, transparent)' : 'none'

  return (
    <ShakeWrap error={error} shakeNonce={shakeNonce}>
      <div ref={containerRef} style={{ position: 'relative', width: '100%' }}>
        {/* Botão principal de exibição */}
        <div
          onClick={() => setIsOpen(o => { const next = !o; if (o) setSearch(''); return next })}
          style={{
            ...inputStyle, cursor: 'pointer',
            borderColor, boxShadow,
            display: 'flex', alignItems: 'center', gap: '0.75rem',
          }}
        >
          {currentCountry && currentCountry.code !== 'un' ? (
            <img src={`https://flagcdn.com/w20/${currentCountry.code}.png`} alt={currentCountry.nome} style={{ width: '20px', borderRadius: '2px', display: 'block' }} />
          ) : (
            <span style={{ fontSize: '1.1rem', display: 'block', lineHeight: 1 }}>🌎</span>
          )}
          <span style={{ flex: 1, color: value ? 'var(--sg-t1)' : 'var(--sg-t2)' }}>{value || 'Selecione...'}</span>
          <motion.div animate={{ rotate: isOpen ? 180 : 0 }} transition={{ duration: 0.2 }} style={{ display: 'flex', alignItems: 'center' }}>
            <ChevronDown size={14} style={{ color: 'var(--sg-t2)', pointerEvents: 'none' }} />
          </motion.div>
        </div>

        {/* Dropdown com busca */}
        <AnimatePresence>
          {isOpen && (
            <motion.div
              initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              style={{
                position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 100,
                background: 'var(--sg-surface)', border: '1.5px solid var(--accent)', borderTop: 'none',
                boxShadow: '0 4px 12px var(--sg-line)', display: 'flex', flexDirection: 'column'
              }}
            >
              <div style={{ padding: '0.5rem', borderBottom: '1px solid var(--sg-line)' }}>
                <input
                  autoFocus
                  type="text"
                  placeholder="Buscar país..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  style={{
                    width: '100%', padding: '0.6rem 0.75rem',
                    border: '1px solid var(--sg-line)', background: 'var(--sg-surface-2)',
                    outline: 'none', fontSize: '0.85rem', fontFamily: "'Inter', sans-serif"
                  }}
                />
              </div>
              <ul style={{ margin: 0, padding: 0, listStyle: 'none', maxHeight: '180px', overflowY: 'auto' }}>
                {filtered.length > 0 ? filtered.map(p => (
                  <li
                    key={p.nome}
                    onClick={() => { onChange(p.nome); setIsOpen(false); setSearch('') }}
                    style={{
                      padding: '0.85rem 1rem', fontSize: '0.85rem', fontFamily: "'Inter', sans-serif",
                      color: 'var(--sg-t1)', cursor: 'pointer', transition: 'background 0.15s, color 0.15s',
                      display: 'flex', alignItems: 'center', gap: '0.75rem'
                    }}
                    onMouseEnter={e => { e.currentTarget.style.background = 'color-mix(in srgb, var(--accent) 6%, transparent)'; e.currentTarget.style.color = 'var(--accent)' }}
                    onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--sg-t1)' }}
                  >
                    {p.code !== 'un' ? (
                      <img src={`https://flagcdn.com/w20/${p.code}.png`} alt={p.nome} style={{ width: '20px', borderRadius: '2px', display: 'block' }} />
                    ) : <span style={{ fontSize: '1.1rem', lineHeight: 1 }}>🌎</span>}
                    {p.nome}
                  </li>
                )) : (
                  <li style={{ padding: '0.85rem 1rem', color: 'var(--sg-t2)', fontSize: '0.85rem', fontFamily: "'Inter', sans-serif" }}>
                    Nenhum país encontrado
                  </li>
                )}
              </ul>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </ShakeWrap>
  )
}

/* ── Selo colorido por região, usado no lugar da "bandeira" pro estado.
     Evita depender de imagens externas de bandeiras estaduais (que não têm
     uma fonte confiável e padronizada como as de país) mantendo, ainda
     assim, uma pista visual rápida por região do Brasil. ── */
const CORES_REGIAO: Record<string, string> = {
  norte: '#2F9E44',
  nordeste: 'var(--accent-d)',
  'centro-oeste': '#C9A227',
  sudeste: 'var(--accent)',
  sul: '#1971C2',
}

function SeloEstado({ uf, regiao, size = 34 }: { uf: string; regiao: string; size?: number }) {
  return (
    <span
      style={{
        width: size, height: size, flexShrink: 0, borderRadius: '6px',
        background: CORES_REGIAO[regiao] ?? 'var(--sg-t2)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontFamily: "'Space Mono', monospace", fontWeight: 700, fontSize: size * 0.34,
        color: 'var(--sg-surface)', letterSpacing: '0.02em',
      }}
    >
      {uf}
    </span>
  )
}

/* ── Seletor de Estado (UF) com busca — mesmo padrão do CountrySelect,
     mas com um selo colorido por região no lugar da bandeira. Busca
     tanto pela sigla (ex: "sp") quanto pelo nome (ex: "são paulo"). ── */
function StateSelect({ value, onChange, error, shakeNonce }: { value: string; onChange: (v: string) => void; error?: boolean; shakeNonce?: number }) {
  const [isOpen, setIsOpen] = useState(false)
  const [search, setSearch] = useState('')
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false)
        setSearch('')
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  const termo = search.trim().toLowerCase()
  const filtered = estados.filter(s => s.nome.toLowerCase().includes(termo) || s.uf.toLowerCase().includes(termo))
  const current = estados.find(s => s.uf === value)
  const borderColor = error ? '#ef4444' : isOpen ? 'var(--accent)' : 'var(--sg-line)'
  const boxShadow = error ? '0 0 0 3px rgba(239,68,68,0.08)' : isOpen ? '0 0 0 3px color-mix(in srgb, var(--accent) 8%, transparent)' : 'none'

  return (
    <ShakeWrap error={error} shakeNonce={shakeNonce}>
      <div ref={containerRef} style={{ position: 'relative', width: '100%' }}>
        <div
          onClick={() => setIsOpen(o => { const next = !o; if (o) setSearch(''); return next })}
          style={{
            ...inputStyle, cursor: 'pointer',
            borderColor, boxShadow,
            display: 'flex', alignItems: 'center', gap: '0.75rem',
          }}
        >
          {current ? (
            <SeloEstado uf={current.uf} regiao={current.regiao} size={26} />
          ) : (
            <span style={{
              width: 26, height: 26, flexShrink: 0, borderRadius: '6px', border: '1.5px dashed var(--sg-line)',
              display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--sg-t3)', fontSize: '0.9rem',
            }}>
              —
            </span>
          )}
          <span style={{ flex: 1, color: value ? 'var(--sg-t1)' : 'var(--sg-t2)' }}>
            {current ? `${current.nome} (${current.uf})` : 'Selecione o estado...'}
          </span>
          <motion.div animate={{ rotate: isOpen ? 180 : 0 }} transition={{ duration: 0.2 }} style={{ display: 'flex', alignItems: 'center' }}>
            <ChevronDown size={14} style={{ color: 'var(--sg-t2)', pointerEvents: 'none' }} />
          </motion.div>
        </div>

        <AnimatePresence>
          {isOpen && (
            <motion.div
              initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15, ease: 'easeOut' }}
              style={{
                position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 100,
                background: 'var(--sg-surface)', border: '1.5px solid var(--accent)', borderTop: 'none',
                boxShadow: '0 4px 12px var(--sg-line)', display: 'flex', flexDirection: 'column'
              }}
            >
              <div style={{ padding: '0.5rem', borderBottom: '1px solid var(--sg-line)' }}>
                <input
                  autoFocus
                  type="text"
                  placeholder="Buscar estado ou sigla (ex: SP)..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  style={{
                    width: '100%', padding: '0.6rem 0.75rem',
                    border: '1px solid var(--sg-line)', background: 'var(--sg-surface-2)',
                    outline: 'none', fontSize: '0.85rem', fontFamily: "'Inter', sans-serif"
                  }}
                />
              </div>
              <ul style={{ margin: 0, padding: 0, listStyle: 'none', maxHeight: '220px', overflowY: 'auto' }}>
                {filtered.length > 0 ? filtered.map(s => (
                  <li
                    key={s.uf}
                    onClick={() => { onChange(s.uf); setIsOpen(false); setSearch('') }}
                    style={{
                      padding: '0.6rem 1rem', fontSize: '0.85rem', fontFamily: "'Inter', sans-serif",
                      color: 'var(--sg-t1)', cursor: 'pointer', transition: 'background 0.15s, color 0.15s',
                      display: 'flex', alignItems: 'center', gap: '0.75rem'
                    }}
                    onMouseEnter={e => { e.currentTarget.style.background = 'color-mix(in srgb, var(--accent) 6%, transparent)'; e.currentTarget.style.color = 'var(--accent)' }}
                    onMouseLeave={e => { e.currentTarget.style.background = 'transparent'; e.currentTarget.style.color = 'var(--sg-t1)' }}
                  >
                    <SeloEstado uf={s.uf} regiao={s.regiao} size={26} />
                    {s.nome}
                  </li>
                )) : (
                  <li style={{ padding: '0.85rem 1rem', color: 'var(--sg-t2)', fontSize: '0.85rem', fontFamily: "'Inter', sans-serif" }}>
                    Nenhum estado encontrado
                  </li>
                )}
              </ul>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </ShakeWrap>
  )
}

/* ── Opções em cartões, erro e bloco que abre ───────────────────── */
function OptionCards<T extends string>({ value, options, onPick, error, min = 240 }: {
  value: string; options: { value: T; label: string; sub?: string }[]; onPick: (v: T) => void; error?: boolean; min?: number
}) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(auto-fill, minmax(${min}px, 1fr))`, gap: '1rem' }}>
      {options.map(opt => {
        const on = value === opt.value
        return (
          <button key={opt.value} type="button" aria-pressed={on} onClick={() => onPick(opt.value)} style={{ padding: '1.25rem', cursor: 'pointer', textAlign: 'left', transition: 'all 0.25s', border: `2px solid ${on ? 'var(--accent)' : error ? '#ef4444' : 'var(--sg-line)'}`, background: on ? 'color-mix(in srgb, var(--accent) 6%, transparent)' : 'var(--sg-surface)' }}>
            <p style={{ fontFamily: "'Montserrat', sans-serif", fontWeight: 700, fontSize: '0.9rem', color: on ? 'var(--accent)' : 'var(--sg-t1)', marginBottom: opt.sub ? '0.3rem' : 0 }}>{opt.label}</p>
            {opt.sub && <p style={{ fontSize: '0.78rem', color: 'var(--sg-t2)', fontFamily: "'Inter', sans-serif" }}>{opt.sub}</p>}
          </button>
        )
      })}
    </div>
  )
}

function ErrorText({ msg }: { msg?: string }) {
  return (
    <AnimatePresence>
      {msg && (
        <motion.span initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} style={errorTextStyle}>
          <AlertCircle size={11} /> {msg}
        </motion.span>
      )}
    </AnimatePresence>
  )
}

function Reveal({ children }: { children: React.ReactNode }) {
  return (
    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }} style={{ overflow: 'hidden' }}>
      {children}
    </motion.div>
  )
}

function FileInput({ label, required = false, value, onChange, error }: {
  label: string; required?: boolean; value: File | null; onChange: (f: File | null) => void; error?: boolean
}) {
  const ref = useRef<HTMLInputElement>(null)
  const [hover, setHover] = useState(false)
  const borderColor = error ? '#ef4444' : (hover || value) ? 'var(--accent)' : 'var(--sg-line)'
  return (
    <Field label={label} required={required}>
      <div
        onClick={() => ref.current?.click()} onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}
        style={{
          border: `1.5px dashed ${borderColor}`, padding: '1.25rem',
          display: 'flex', alignItems: 'center', gap: '0.75rem', cursor: 'pointer', transition: 'border-color 0.2s, background 0.2s',
          background: value ? 'color-mix(in srgb, var(--accent) 4%, transparent)' : error ? 'rgba(239,68,68,0.03)' : 'var(--sg-surface-2)',
        }}
      >
        {value ? (
          <>
            <Check size={16} style={{ color: 'var(--accent)', flexShrink: 0 }} />
            <span style={{ fontSize: '0.85rem', color: 'var(--sg-t1)', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value.name}</span>
            <button type="button" onClick={e => { e.stopPropagation(); onChange(null) }} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--sg-t2)', padding: 0, display: 'flex' }}><X size={14} /></button>
          </>
        ) : (
          <>
            <Upload size={16} style={{ color: 'var(--sg-t2)', flexShrink: 0 }} />
            <span style={{ fontSize: '0.85rem', color: 'var(--sg-t2)' }}>Clique para enviar ou arraste o arquivo</span>
          </>
        )}
      </div>
      <input ref={ref} type="file" style={{ display: 'none' }} onChange={e => onChange(e.target.files?.[0] || null)} />
    </Field>
  )
}

function QuantityStepper({ label, value, onChange, min = 0, max = 10 }: {
  label: string; value: number; onChange: (v: number) => void; min?: number; max?: number
}) {
  return (
    <div>
      <label style={labelStyle}>{label}</label>
      <div style={{ display: 'flex', alignItems: 'center', border: '1.5px solid var(--sg-line)', width: 'fit-content' }}>
        <button type="button" onClick={() => onChange(Math.max(min, value - 1))}
          style={{ width: '2.5rem', height: '2.5rem', border: 'none', borderRight: '1.5px solid var(--sg-line)', background: 'var(--sg-surface)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--sg-t2)' }}>
          <Minus size={14} />
        </button>
        <span style={{ width: '2.75rem', textAlign: 'center', fontFamily: "'Space Mono', monospace", fontSize: '0.9rem', fontWeight: 700, color: 'var(--sg-t1)' }}>{value}</span>
        <button type="button" onClick={() => onChange(Math.min(max, value + 1))}
          style={{ width: '2.5rem', height: '2.5rem', border: 'none', borderLeft: '1.5px solid var(--sg-line)', background: 'var(--sg-surface)', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--sg-t2)' }}>
          <Plus size={14} />
        </button>
      </div>
    </div>
  )
}

/* ── Bloco de acompanhante ───────────────────────────────────────── */
function BlocoAcompanhante({ titulo, data, onChange, onRemove, rgObrigatorio = false }: {
  titulo: string; data: Acompanhante; onChange: (field: keyof Acompanhante, value: string) => void; onRemove?: () => void; rgObrigatorio?: boolean
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      style={{ border: '1px solid var(--sg-line)', padding: '1.75rem', background: 'var(--sg-surface-2)' }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem' }}>
        <span style={{ fontFamily: "'Space Mono', monospace", fontSize: '0.65rem', fontWeight: 700, letterSpacing: '0.15em', textTransform: 'uppercase' as const, color: 'var(--accent)' }}>
          {titulo}
        </span>
        {onRemove && (
          <button type="button" onClick={onRemove}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--sg-t2)', display: 'flex', alignItems: 'center', gap: '0.4rem', fontFamily: "'Space Mono', monospace", fontSize: '0.6rem', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase' as const, transition: 'color 0.2s' }}
            onMouseEnter={e => { (e.currentTarget as HTMLElement).style.color = '#ef4444' }} onMouseLeave={e => { (e.currentTarget as HTMLElement).style.color = 'var(--sg-t2)' }}
          >
            <Trash2 size={13} /> Remover
          </button>
        )}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '1rem' }}>
        <Field label="Nome Completo" required><Input value={data.nome} onChange={v => onChange('nome', v)} placeholder="Nome completo" mask="nome" /></Field>
        <Field label="RG" required={rgObrigatorio}><Input value={data.rg} onChange={v => onChange('rg', v)} placeholder="00.000.000-0" mask="rg" /></Field>
        <Field label="Idade" required><Input value={data.idade} onChange={v => onChange('idade', v)} placeholder="Ex: 32" mask="idade" /></Field>
        <Field label="Sexo"><Select value={data.sexo} onChange={v => onChange('sexo', v)} options={['Masculino', 'Feminino', 'Prefiro não informar']} /></Field>
        <Field label="Tamanho da Camiseta" required><Select value={data.tamanhoCamiseta} onChange={v => onChange('tamanhoCamiseta', v)} options={TAMANHOS_CAMISETA} /></Field>
        <Field label="WhatsApp"><Input value={data.whatsapp} onChange={v => onChange('whatsapp', v)} placeholder="(11) 99999-9999" mask="whatsapp" /></Field>
        <Field label="Email" required><Input value={data.email} onChange={v => onChange('email', v)} type="email" placeholder="email@exemplo.com" /></Field>
      </div>
    </motion.div>
  )
}

/* ── Step indicator e Linhas de Revisão ──────────────────────────── */
/* ── Veículos animados do indicador de etapas ────────────────────── */
function JetIcon({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size * .6} viewBox="0 0 50 30" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 20h30l10-6-6-2H24l-4-5h-6l2 5H8z" fill="currentColor" fillOpacity=".18" />
      <path d="M20 7l-3-3" />
      <path className="sg-wave" d="M2 26c4 0 4-2 8-2s4 2 8 2 4-2 8-2 4 2 8 2 4-2 8-2" />
    </svg>
  )
}

function QuadIcon({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size * .7} viewBox="0 0 44 30" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 18l5-8h14l6 8" fill="currentColor" fillOpacity=".18" />
      <path d="M18 10l-2-5h-4" />
      <g className="sg-wheel"><circle cx="9" cy="22" r="5.5" /><path d="M9 16.5v11M3.5 22h11" /></g>
      <g className="sg-wheel"><circle cx="35" cy="22" r="5.5" /><path d="M35 16.5v11M29.5 22h11" /></g>
    </svg>
  )
}

/** UTV visto de cima, virado para a direita, para a rota de Campos. */
function UtvIcon() {
  return <svg width="40" height="30" viewBox="-24 -18 48 36" aria-hidden="true"><g transform="rotate(-90) scale(.75)"><UtvTop /></g></svg>
}

const STEP_X = [0, 500, 1000]

/**
 * Rota das etapas no jeito do destino: rastro de jet na onda (Angra), trilha de curvas de nível (Capitólio),
 * bordejo de veleiro (São Sebastião), marcas de pneu (Campos), estrada de terra com carimbo de PC (Serra Negra).
 * O veículo anda pela rota até a etapa atual.
 */
function StepIndicator({ current, mode, signature = 'serra' }: { current: number; mode: ExpeditionMode; signature?: Signature }) {
  const steps = ['Dados pessoais', mode === 'por mar' ? 'Jet e habilitação' : 'Veículo', 'Revisão']
  const pct = current / (steps.length - 1)
  const Vehicle = signature === 'serra' || signature === 'poeira' ? UtvIcon : mode === 'por mar' ? JetIcon : QuadIcon
  const spring = { type: 'spring', stiffness: 70, damping: 18 } as const
  const clip = `sg-route-${signature}`
  const extra = signature === 'canion' ? [-9, 9, -16, 16] : signature === 'serra' ? [-7, 7] : signature === 'mar' ? [-5, 5] : []
  return (
    <div className={`sg-steps is-${signature}`} role="group" aria-label={`Etapa ${current + 1} de ${steps.length}: ${steps[current]}`}>
      <div className="sg-route">
        <svg viewBox="0 0 1000 60" preserveAspectRatio="none" className="sg-route-svg" aria-hidden="true">
          <defs><clipPath id={clip}><motion.rect x="-10" y="0" height="60" initial={false} animate={{ width: pct * 1000 + 10 }} transition={spring} /></clipPath></defs>
          <path d={routePath(signature)} className="sg-route-base" />
          <g clipPath={`url(#${clip})`}>
            <path d={routePath(signature)} className="sg-route-glow" />
            {extra.map(dy => <path key={dy} d={routePath(signature, dy)} className={`sg-route-side${Math.abs(dy) > 12 ? ' is-far' : ''}`} />)}
            <path d={routePath(signature)} className="sg-route-line" />
          </g>
        </svg>
        {STEP_X.map((x, i) => (
          <span key={x} className={`sg-mark${i < current ? ' is-done' : i === current ? ' is-now' : ''}`} style={{ left: `${x / 10}%`, top: `${routeY(signature, x) / 60 * 100}%` }}>
            {signature === 'poeira' && <b>PC {String(i + 1).padStart(2, '0')}</b>}
          </span>
        ))}
        <motion.div className="sg-steps-vehicle" initial={false} animate={{ left: `${pct * 100}%`, top: `${routeY(signature, pct * 1000) / 60 * 100}%` }} transition={spring}>
          <span className="sg-steps-bob"><Vehicle /></span>
        </motion.div>
      </div>
      <ol className="sg-steps-labels">
        {steps.map((label, i) => (
          <li key={label} className={i < current ? 'is-done' : i === current ? 'is-now' : undefined}>
            {i < current && <Check size={12} aria-hidden="true" />} {label}
          </li>
        ))}
      </ol>
    </div>
  )
}

const STAMP: Record<Signature, string> = {
  mar: 'A bordo', canion: 'Rota traçada', nautica: 'Rumo confirmado', serra: 'Na trilha', trilha: 'Na trilha', poeira: 'PC confirmado',
}

/** Carimbo da tela de sucesso: batido na tela com o veículo e a frase do destino. */
function SuccessStamp({ signature = 'serra', mode }: { signature?: Signature; mode: ExpeditionMode }) {
  const Vehicle = signature === 'serra' || signature === 'poeira' ? UtvIcon : mode === 'por mar' ? JetIcon : QuadIcon
  return (
    <div className={`sg-stamp is-${signature}`}>
      <Vehicle />
      <b>{STAMP[signature]}</b>
      <small>Inscrição recebida</small>
    </div>
  )
}

function RevisaoLinha({ label, value }: { label: string; value: string }) {
  if (!value) return null
  return (
    <div style={{ display: 'flex', borderBottom: '1px solid var(--sg-line)', padding: '0.6rem 0' }}>
      <span style={{ fontFamily: "'Space Mono', monospace", fontSize: '0.6rem', fontWeight: 700, letterSpacing: '0.12em', textTransform: 'uppercase' as const, color: 'var(--sg-t2)', width: '45%', flexShrink: 0 }}>{label}</span>
      <span style={{ fontSize: '0.875rem', color: 'var(--sg-t1)', fontWeight: 500 }}>{value}</span>
    </div>
  )
}

function BtnVoltar({ onClick }: { onClick: () => void }) {
  return (
    <motion.button
      type="button" onClick={onClick} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: '0.5rem', background: 'none', border: '1.5px solid var(--sg-line)',
        padding: '0.875rem 1.75rem', cursor: 'pointer', fontFamily: "'Space Mono', monospace", fontSize: '0.65rem',
        fontWeight: 700, letterSpacing: '0.15em', textTransform: 'uppercase' as const, color: 'var(--sg-t2)', transition: 'all 0.2s',
      }}
      onMouseEnter={e => { const el = e.currentTarget as HTMLElement; el.style.borderColor = 'var(--sg-t1)'; el.style.color = 'var(--sg-t1)' }}
      onMouseLeave={e => { const el = e.currentTarget as HTMLElement; el.style.borderColor = 'var(--sg-line)'; el.style.color = 'var(--sg-t2)' }}
    >
      <ArrowLeft size={14} /> Voltar
    </motion.button>
  )
}

/* ══════════════════════════════════════════════════════════════════ */
function ExpedicaoForm({ destination }: { destination: Destination }) {
  const PROTOCOL_REQUEST_KEY = protocolRequestKey(destination.slug)
  const eventName = `Expedição ${destination.name}`
  const isJet = destination.mode === 'por mar'
  // Pacote casal: a inscrição já nasce como piloto + 1 acompanhante, sem adicionais.
  const couple = !!destination.signup?.couple
  const [step, setStep]       = useState(0)
  const [data, setData]       = useState<DadosFormulario>(() => couple ? { ...initialData, tipoInscricao: 'dupla' } : initialData)
  const [enviado, setEnviado] = useState(false)
  const { scrollYProgress } = useScroll()
  const [enviando, setEnviando] = useState(false)
  const [erroEnvio, setErroEnvio] = useState('')
  const [protocolo, setProtocolo] = useState('')
  const [erroValidacao, setErroValidacao] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [shakeNonce, setShakeNonce] = useState(0)
  const topRef = useRef<HTMLDivElement>(null)
  const fieldRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const requestIdRef = useRef('')
  const submittingRef = useRef(false)

  // SCROLL FIX: Joga a tela pro topo sempre que a página for aberta
  useEffect(() => {
    if (!window.location.hash) window.scrollTo(0, 0)
  }, [])

  const set = (field: keyof DadosFormulario, value: unknown) =>
    setData(p => ({ ...p, [field]: value }))

  const setAcomp = (field: keyof Acompanhante, value: string) =>
    setData(p => ({ ...p, acompanhante: { ...p.acompanhante, [field]: value } }))

  const LIMITE_ACOMPANHANTES_ADICIONAIS = 3

  const addAdicional = () =>
    setData(p => p.acompanhantesAdicionais.length >= LIMITE_ACOMPANHANTES_ADICIONAIS
      ? p
      : { ...p, acompanhantesAdicionais: [...p.acompanhantesAdicionais, acompanhanteVazio()] })

  const removeAdicional = (i: number) =>
    setData(p => ({ ...p, acompanhantesAdicionais: p.acompanhantesAdicionais.filter((_, idx) => idx !== i) }))

  const setAdicional = (i: number, field: keyof Acompanhante, value: string) =>
    setData(p => {
      const list = [...p.acompanhantesAdicionais]
      list[i] = { ...list[i], [field]: value }
      return { ...p, acompanhantesAdicionais: list }
    })

  const scrollTop = () => setTimeout(() => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)

  const scrollToFirstError = (errs: Errors, order: string[]) => {
    const firstKey = order.find(k => errs[k])
    if (firstKey) {
      setTimeout(() => {
        fieldRefs.current[firstKey]?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }, 80)
    }
  }

  /* ── Validação Step 0 — Dados Pessoais ──────────────────────────── */
  const validarStep0 = (): Errors => {
    const e: Errors = {}
    if (!data.tipoInscricao) e.tipoInscricao = 'Selecione o tipo de inscrição.'

    if (!data.nome.trim()) e.nome = 'Informe seu nome completo.'
    else if (!isValidNomeCompleto(data.nome)) e.nome = 'Informe nome e sobrenome, apenas letras.'

    if (!data.email.trim()) e.email = 'Informe seu email.'
    else if (!isValidEmail(data.email)) e.email = 'Digite um email válido.'

    if (data.whatsapp.replace(/\D/g, '').length !== 11) e.whatsapp = 'Informe um WhatsApp válido, com DDD.'

    if (!data.nacionalidade) e.nacionalidade = 'Selecione sua nacionalidade.'

    if (!isValidCPF(data.cpf)) e.cpf = 'Informe um CPF válido.'

    if (!data.estadoCivil) e.estadoCivil = 'Selecione o estado civil.'

    if (data.rg.replace(/[^a-zA-Z0-9]/g, '').length < 7) e.rg = 'Informe um RG válido.'

    if (!data.orgaoEmissor.trim()) e.orgaoEmissor = 'Informe o órgão emissor.'

    if (!data.tamanhoCamiseta) e.tamanhoCamiseta = 'Selecione o tamanho da camiseta.'

    if (!data.endereco.trim()) e.endereco = 'Informe o endereço.'
    if (!data.numero.trim()) e.numero = 'Informe o número.'
    if (!data.bairro.trim()) e.bairro = 'Informe o bairro.'
    if (!data.estado) e.estado = 'Selecione o estado.'
    if (data.cep.replace(/\D/g, '').length !== 8) e.cep = 'Informe um CEP válido.'

    if (!data.comoChegou) e.comoChegou = 'Selecione uma opção.'
    if (data.comoChegou === 'Outro' && !data.comoChegouOutro.trim()) e.comoChegouOutro = 'Especifique como chegou até nós.'

    if (data.tipoInscricao === 'dupla') {
      const p = data.acompanhante
      if (!p.nome.trim() || !p.email.trim()) {
        e.acompanhante = 'Preencha nome e email do acompanhante principal.'
      } else if (!isValidEmail(p.email)) {
        e.acompanhante = 'Email do acompanhante principal inválido.'
      } else if (p.rg.replace(/[^a-zA-Z0-9]/g, '').length < 7) {
        e.acompanhante = 'Informe o RG do acompanhante principal.'
      } else if (!p.idade.trim()) {
        e.acompanhante = 'Informe a idade do acompanhante principal.'
      } else if (!p.tamanhoCamiseta) {
        e.acompanhante = 'Selecione o tamanho da camiseta do acompanhante principal.'
      }

      for (const ac of data.acompanhantesAdicionais) {
        if (!ac.nome.trim() || !ac.email.trim() || !isValidEmail(ac.email)) {
          e.acompanhante = 'Verifique nome e email de todos os acompanhantes adicionados.'
          break
        }
        if (!ac.idade.trim()) {
          e.acompanhante = 'Informe a idade de todos os acompanhantes adicionados.'
          break
        }
        if (!ac.tamanhoCamiseta) {
          e.acompanhante = 'Selecione o tamanho da camiseta de todos os acompanhantes adicionados.'
          break
        }
      }
    }
    return e
  }

  /* ── Validação Step 1 — Veículo ─────────────────────────────────── */
  const validarStep1 = (): Errors => {
    const e: Errors = {}
    const anoValido = (ano: string) => {
      const n = parseInt(ano, 10)
      return ano.length === 4 && !isNaN(n) && n >= 1980 && n <= new Date().getFullYear() + 1
    }
    if (isJet) {
      if (!data.jetDono) e.jetDono = 'Diga em nome de quem está o jet.'
      if (data.jetDono === 'terceiro') {
        if (!data.jetTitular) e.jetTitular = 'Diga se o dono é pessoa física ou jurídica.'
        else {
          if (data.titularNome.trim().length < 3) e.titularNome = data.jetTitular === 'pf' ? 'Informe o nome do dono.' : 'Informe a razão social.'
          if (data.jetTitular === 'pf' && !isValidCPF(data.titularDoc)) e.titularDoc = 'Informe um CPF válido.'
          if (data.jetTitular === 'pj' && data.titularDoc.replace(/\D/g, '').length !== 14) e.titularDoc = 'Informe um CNPJ com 14 dígitos.'
        }
      }
      if (data.marcaJet.trim().length < 2) e.marcaJet = 'Informe a marca do jet.'
      if (!data.modeloJet.trim()) e.modeloJet = 'Informe o modelo do jet.'
      if (!anoValido(data.anoJet)) e.anoJet = 'Informe um ano de fabricação válido.'
      if (data.inscricaoJet.trim().length < 3) e.inscricaoJet = 'Informe o número de inscrição do jet.'
      if (!data.docJet) e.docJet = 'Envie o documento do jet ski.'
      if (data.numeroArrais.trim().length < 5) e.numeroArrais = 'Informe o número da habilitação.'
      if (!data.validadeArrais) e.validadeArrais = 'Informe a validade da habilitação.'
      else if (data.validadeArrais < new Date().toISOString().slice(0, 10)) e.validadeArrais = 'A habilitação está vencida.'
      if (!data.docArrais) e.docArrais = 'Envie a habilitação de motonauta.'
      if (!data.confirmacao) e.confirmacao = 'Confirme que as informações são verdadeiras para continuar.'
      return e
    }
    if (!data.temVeiculo) e.temVeiculo = 'Selecione uma opção.'

    // CNH é exigida em ambos os casos (tendo veículo próprio ou precisando alugar)
    if (data.temVeiculo === 'sim' || data.temVeiculo === 'nao') {
      if (data.numeroCnh.replace(/\D/g, '').length !== 11) e.numeroCnh = 'Informe um número de CNH válido (11 dígitos).'
      if (!data.validadeCnh) e.validadeCnh = 'Informe a validade da CNH.'
      else if (data.validadeCnh < new Date().toISOString().slice(0, 10)) e.validadeCnh = 'A CNH está vencida.'
      if (!data.docCnh) e.docCnh = 'Envie o documento da CNH.'
    }

    if (data.temVeiculo === 'sim') {
      if (!data.modeloVeiculo.trim() || data.modeloVeiculo.trim().length < 2) e.modeloVeiculo = 'Informe o modelo do UTV, Quadriciclo ou 4x4.'
      const anoNum = parseInt(data.anoVeiculo, 10)
      const anoAtual = new Date().getFullYear()
      if (data.anoVeiculo.length !== 4 || isNaN(anoNum) || anoNum < 1980 || anoNum > anoAtual + 1) e.anoVeiculo = 'Informe um ano de fabricação válido.'
    }

    if (data.temVeiculo === 'nao') {
      if (!data.tipoLocacao) e.tipoLocacao = 'Selecione o que você precisa alugar.'
      else if (data.tipoLocacao === 'personalizado' && (data.qtdQuadriciclos + data.qtdUtvs) < 1) {
        e.tipoLocacao = 'Informe ao menos 1 veículo na opção personalizada.'
      }
    }

    if (!data.confirmacao) e.confirmacao = 'Confirme que as informações são verdadeiras para continuar.'
    return e
  }

  const nextStep = () => {
    if (step === 0) {
      const errs = validarStep0()
      if (Object.keys(errs).length) {
        setErrors(errs)
        setShakeNonce(n => n + 1)
        setErroValidacao('Alguns campos precisam da sua atenção antes de continuar.')
        scrollToFirstError(errs, ['tipoInscricao', 'nome', 'email', 'whatsapp', 'nacionalidade', 'cpf', 'estadoCivil', 'rg', 'orgaoEmissor', 'tamanhoCamiseta', 'acompanhante', 'endereco', 'numero', 'bairro', 'cep', 'estado', 'comoChegou', 'comoChegouOutro'])
        return
      }
    }
    if (step === 1) {
      const errs = validarStep1()
      if (Object.keys(errs).length) {
        setErrors(errs)
        setShakeNonce(n => n + 1)
        setErroValidacao('Verifique os campos destacados antes de continuar.')
        scrollToFirstError(errs, isJet
          ? ['jetDono', 'jetTitular', 'titularNome', 'titularDoc', 'marcaJet', 'modeloJet', 'anoJet', 'inscricaoJet', 'docJet', 'numeroArrais', 'validadeArrais', 'docArrais', 'confirmacao']
          : ['temVeiculo', 'numeroCnh', 'validadeCnh', 'modeloVeiculo', 'anoVeiculo', 'docCnh', 'tipoLocacao', 'confirmacao'])
        return
      }
    }
    setErrors({})
    setErroValidacao('')
    setStep(p => p + 1)
    scrollTop()
  }

  const prevStep = () => { setErrors({}); setErroValidacao(''); setStep(p => p - 1); scrollTop() }

  /* ── Envio para o Basin ──────────────────────────────────────── */
  // Monta os campos de texto (sempre enviados)
  const montarCamposTexto = (formData: FormData, numeroProtocolo: string) => {
    formData.append('_subject', `Nova inscrição ${numeroProtocolo} — ${data.nome} (${eventName})`)
    formData.append('Protocolo da inscrição', numeroProtocolo)
    formData.append('Evento', `${eventName} — ${destination.nextEdition.dateLabel}`)

    formData.append('Tipo de Inscrição', couple ? 'Pacote casal' : data.tipoInscricao === 'individual' ? 'Piloto Individual' : 'Piloto + Acompanhante')
    formData.append('Nome', data.nome)
    formData.append('Email', data.email)
    formData.append('WhatsApp', data.whatsapp)
    formData.append('Nacionalidade', data.nacionalidade)
    formData.append('CPF', data.cpf)
    formData.append('Estado Civil', data.estadoCivil)
    formData.append('RG', data.rg)
    formData.append('Órgão Emissor', data.orgaoEmissor)
    formData.append('Tamanho Camiseta', data.tamanhoCamiseta)

    formData.append('Endereço', `${data.endereco}, ${data.numero}${data.complemento ? ' - ' + data.complemento : ''}, ${data.bairro}, ${data.estado} - CEP ${data.cep}`)

    formData.append('Como chegou', data.comoChegou === 'Outro' ? `Outro: ${data.comoChegouOutro}` : data.comoChegou)

    if (data.tipoInscricao === 'dupla') {
      formData.append('Acompanhante Principal - Nome', data.acompanhante.nome)
      formData.append('Acompanhante Principal - RG', data.acompanhante.rg)
      formData.append('Acompanhante Principal - Idade', data.acompanhante.idade)
      formData.append('Acompanhante Principal - Tamanho Camiseta', data.acompanhante.tamanhoCamiseta)
      formData.append('Acompanhante Principal - Sexo', data.acompanhante.sexo)
      formData.append('Acompanhante Principal - WhatsApp', data.acompanhante.whatsapp)
      formData.append('Acompanhante Principal - Email', data.acompanhante.email)

      data.acompanhantesAdicionais.forEach((ac, i) => {
        formData.append(`Acompanhante Adicional ${i + 1} - Nome`, ac.nome)
        formData.append(`Acompanhante Adicional ${i + 1} - RG`, ac.rg)
        formData.append(`Acompanhante Adicional ${i + 1} - Idade`, ac.idade)
        formData.append(`Acompanhante Adicional ${i + 1} - Tamanho Camiseta`, ac.tamanhoCamiseta)
        formData.append(`Acompanhante Adicional ${i + 1} - Sexo`, ac.sexo)
        formData.append(`Acompanhante Adicional ${i + 1} - WhatsApp`, ac.whatsapp)
        formData.append(`Acompanhante Adicional ${i + 1} - Email`, ac.email)
      })
    }

    if (isJet) {
      formData.append('Jet em nome de', data.jetDono === 'proprio' ? 'Próprio participante' : data.jetTitular === 'pf' ? 'Outra pessoa (pessoa física)' : 'Empresa (pessoa jurídica)')
      if (data.jetDono === 'terceiro') {
        formData.append(data.jetTitular === 'pf' ? 'Nome do dono' : 'Razão social', data.titularNome)
        formData.append(data.jetTitular === 'pf' ? 'CPF do dono' : 'CNPJ', data.titularDoc)
      }
      formData.append('Marca do jet', data.marcaJet)
      formData.append('Modelo do jet', data.modeloJet)
      formData.append('Ano do jet', data.anoJet)
      formData.append('Inscrição do jet', data.inscricaoJet)
      formData.append('Habilitação de motonauta', data.numeroArrais)
      formData.append('Validade da habilitação', data.validadeArrais.split('-').reverse().join('/'))
      return
    }

    formData.append('Possui veículo próprio', data.temVeiculo === 'sim' ? 'Sim' : 'Não')

    // Número da CNH é exigido em ambos os casos
    formData.append('Número CNH', data.numeroCnh)
    formData.append('Validade CNH', data.validadeCnh.split('-').reverse().join('/'))

    if (data.temVeiculo === 'sim') {
      formData.append('Modelo do veículo', data.modeloVeiculo)
      formData.append('Ano do veículo', data.anoVeiculo)
    } else if (data.temVeiculo === 'nao') {
      formData.append('Tipo de Locação', data.tipoLocacao)
      if (data.tipoLocacao === 'personalizado') {
        formData.append('Qtd. Quadriciclos', String(data.qtdQuadriciclos))
        formData.append('Qtd. UTVs', String(data.qtdUtvs))
        formData.append('Observações Locação', data.observacaoLocacao)
      }
    }
  }

  const handleEnviar = async () => {
    if (submittingRef.current) return
    submittingRef.current = true
    setEnviando(true)
    setErroEnvio('')

    const controller = new AbortController()
    const timeoutId = window.setTimeout(() => controller.abort(), SUBMISSION_TIMEOUT_MS)
    let failureStage: 'protocol' | 'basin' = 'protocol'

    try {
      let requestId = requestIdRef.current
      if (!requestId) {
        try {
          requestId = window.sessionStorage.getItem(PROTOCOL_REQUEST_KEY) || ''
        } catch {
          requestId = ''
        }
      }
      if (!REQUEST_ID_PATTERN.test(requestId)) requestId = crypto.randomUUID()
      requestIdRef.current = requestId
      try {
        window.sessionStorage.setItem(PROTOCOL_REQUEST_KEY, requestId)
      } catch {
        // A referência em memória preserva o identificador durante esta visita.
      }

      const protocolResponse = await fetch('/api/protocol', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ requestId, expedition: destination.slug }),
        signal: controller.signal,
      })
      if (!protocolResponse.ok) throw new Error('Falha ao gerar protocolo')
      const protocolBody = await protocolResponse.json() as { protocol?: unknown }
      if (typeof protocolBody.protocol !== 'string' || !/^\d{3,}$/.test(protocolBody.protocol)) {
        throw new Error('Protocolo inválido')
      }
      const numeroProtocolo = protocolBody.protocol

      failureStage = 'basin'
      const formData = new FormData()
      montarCamposTexto(formData, numeroProtocolo)
      if (data.docCnh) formData.append('Documento CNH', data.docCnh)
      if (data.docVeiculo) formData.append('Documento do Veículo', data.docVeiculo)
      if (data.docJet) formData.append('Documento do jet ski', data.docJet)
      if (data.docArrais) formData.append('Documento da habilitação de motonauta', data.docArrais)

      const resp = await fetch(destination.signup!.endpoint, {
        method: 'POST',
        body: formData,
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      })

      if (!resp.ok) throw new Error('Falha no envio')

      setProtocolo(numeroProtocolo)
      setEnviado(true)
      requestIdRef.current = ''
      try {
        window.sessionStorage.removeItem(PROTOCOL_REQUEST_KEY)
      } catch {
        // A inscrição foi enviada; a limpeza local é opcional.
      }
      scrollTop()
    } catch (err) {
      console.error(err)
      setErroEnvio(failureStage === 'protocol'
        ? 'Não foi possível gerar o protocolo agora. Verifique sua conexão e tente novamente.'
        : 'Não foi possível enviar sua inscrição. Verifique sua conexão e tente novamente.')
    } finally {
      window.clearTimeout(timeoutId)
      submittingRef.current = false
      setEnviando(false)
    }
  }

  const totalAcomp = data.tipoInscricao === 'dupla' ? 1 + data.acompanhantesAdicionais.length : 0

  /* ── Tela de sucesso ─────────────────────────────────────────── */
  if (enviado) {
    return (
      <div className={`cinema sg sg-success is-${destination.slug}`} style={{ '--accent': destination.theme.accent, '--accent2': destination.theme.accent2 } as CSSProperties}>
        <FormBackdrop signature={destination.theme.signature} />
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }} style={{ position: 'relative', textAlign: 'center', maxWidth: '480px' }}>
          <SuccessStamp signature={destination.theme.signature} mode={destination.mode} />
          <motion.h2 initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.35, ease: [0.16, 1, 0.3, 1] }} style={{ fontFamily: "'Montserrat', sans-serif", fontWeight: 900, fontSize: 'clamp(2rem,5vw,3rem)', color: 'var(--sg-t1)', lineHeight: 0.95, letterSpacing: '-0.025em', marginBottom: '1.25rem' }}>INSCRIÇÃO ENVIADA!</motion.h2>
          <p style={{ fontFamily: "'Space Mono', monospace", fontSize: '0.7rem', fontWeight: 700, letterSpacing: '0.15em', textTransform: 'uppercase', color: 'var(--sg-t2)', marginBottom: '0.35rem' }}>Seu protocolo</p>
          <p aria-label={`Protocolo ${protocolo}`} style={{ fontFamily: "'Montserrat', sans-serif", fontWeight: 900, fontSize: 'clamp(2rem,5vw,3rem)', color: 'var(--accent)', lineHeight: 1, marginBottom: '0.5rem' }}>{protocolo}</p>
          <p style={{ fontSize: '0.85rem', color: 'var(--sg-t2)', marginBottom: '1.5rem' }}>Guarde este número para identificar sua inscrição.</p>
          <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.5, ease: [0.16, 1, 0.3, 1] }} style={{ color: 'var(--sg-t2)', fontSize: '1rem', lineHeight: 1.8, marginBottom: '2rem' }}>Recebemos sua inscrição para a <strong style={{ color: 'var(--sg-t1)' }}>{eventName}</strong> ({destination.nextEdition.dateLabel}). Nossa equipe entrará em contato em breve com os detalhes e o valor final conforme o número de acompanhantes.</motion.p>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6, delay: 0.75 }} style={{ fontFamily: "'Space Mono', monospace", fontSize: '0.65rem', fontWeight: 700, letterSpacing: '0.15em', textTransform: 'uppercase' as const, color: 'var(--sg-t3)' }}>Você já pode fechar esta guia</motion.p>
        </motion.div>
      </div>
    )
  }

  return (
    <div className={`cinema sg is-${destination.slug}`} style={{ '--accent': destination.theme.accent, '--accent2': destination.theme.accent2 } as CSSProperties}>
      <div className="cinema-grain" aria-hidden="true" />

      {/* ── TOPO ─────────────────────────────────────────────── */}
      <section className="sg-hero" aria-labelledby="sg-title">
        <img className="sg-hero-img" src={destination.cover} alt="" fetchPriority="high" style={{ objectPosition: destination.coverPosition ?? 'center' }} />
        {destination.effect && <Suspense fallback={null}><DustEffect src={destination.cover} kind={destination.effect} /></Suspense>}
        {destination.theme.signature === 'canion' && <TopoLines />}
        {destination.theme.signature === 'nautica' && <ChartGrid />}
        {destination.theme.signature === 'trilha' && <ValleyFog progress={scrollYProgress} />}
        <div className="sg-hero-shade" aria-hidden="true" />
        {destination.theme.signature === 'serra' && <DashGauges progress={scrollYProgress} />}
        <Link to={expeditionPath(destination.slug)} className="sg-back">← {destination.name}</Link>
        <div className="sg-hero-credit">
          <p className="sg-kicker">Inscrição</p>
          <h1 id="sg-title" className="cinema-display"><span><i>{destination.name}</i></span></h1>
          <p className="sg-when">{destination.nextEdition.dateLabel} · {destination.state}</p>
        </div>
      </section>

      {/* ── FORMULÁRIO ───────────────────────────────────────── */}
      <section id={REGISTRATION_SECTION_ID} className="sg-fields" aria-label="Formulário de inscrição" style={{ padding: 'clamp(3rem,6vh,5rem) clamp(1.5rem,5vw,7rem) clamp(6rem,10vh,8rem)', scrollMarginTop: '6rem' }}>
        <FormBackdrop signature={destination.theme.signature} />
        <div ref={topRef} style={{ maxWidth: '720px', margin: '0 auto', scrollMarginTop: '6rem' }}>

          <div style={{ marginBottom: '3rem' }}>
            <StepIndicator current={step} mode={destination.mode} signature={destination.theme.signature} />
          </div>

          <AnimatePresence mode="wait">

            {/* ══ STEP 0 — Dados Pessoais ══════════════════════ */}
            {step === 0 && (
              <motion.div key="step0" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}>

                {couple && (
                  <p style={{ marginBottom: '2.5rem', padding: '0.875rem 1rem', background: 'color-mix(in srgb, var(--accent) 6%, transparent)', border: '1px solid color-mix(in srgb, var(--accent) 20%, transparent)', fontSize: '0.88rem', color: 'var(--sg-t2)', lineHeight: 1.6, fontFamily: "'Inter', sans-serif" }}>
                    <strong style={{ color: 'var(--sg-t1)' }}>Pacote casal.</strong> A inscrição vale para você e mais uma pessoa: preencha os seus dados e, logo abaixo, os dela.
                  </p>
                )}

                {/* Tipo de inscrição */}
                {!couple && <div style={{ marginBottom: '2.5rem' }} ref={el => { fieldRefs.current['tipoInscricao'] = el }}>
                  <p style={{ ...labelStyle, marginBottom: '1rem' }}>Tipo de Inscrição {requiredStar}</p>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '1rem' }}>
                    {[{ value: 'individual', label: 'Piloto Individual', sub: 'Apenas o piloto' }, { value: 'dupla', label: 'Piloto + Acompanhante', sub: 'Piloto e acompanhantes' }].map(opt => (
                      <button key={opt.value} type="button" onClick={() => { set('tipoInscricao', opt.value); setErrors(p => ({ ...p, tipoInscricao: '' })) }} style={{ padding: '1.25rem', cursor: 'pointer', textAlign: 'left', transition: 'all 0.25s', border: `2px solid ${data.tipoInscricao === opt.value ? 'var(--accent)' : errors.tipoInscricao ? '#ef4444' : 'var(--sg-line)'}`, background: data.tipoInscricao === opt.value ? 'color-mix(in srgb, var(--accent) 5%, transparent)' : 'var(--sg-surface)' }}>
                        <p style={{ fontFamily: "'Montserrat', sans-serif", fontWeight: 700, fontSize: '0.9rem', color: data.tipoInscricao === opt.value ? 'var(--accent)' : 'var(--sg-t1)', marginBottom: '0.3rem' }}>{opt.label}</p>
                        <p style={{ fontSize: '0.78rem', color: 'var(--sg-t2)', fontFamily: "'Inter', sans-serif" }}>{opt.sub}</p>
                      </button>
                    ))}
                  </div>
                  <AnimatePresence>
                    {errors.tipoInscricao && (
                      <motion.span initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} style={errorTextStyle}>
                        <AlertCircle size={11} /> {errors.tipoInscricao}
                      </motion.span>
                    )}
                  </AnimatePresence>
                  <AnimatePresence>
                    {data.tipoInscricao && (
                      <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} style={{ marginTop: '0.875rem', padding: '0.875rem 1rem', background: 'color-mix(in srgb, var(--accent) 6%, transparent)', border: '1px solid color-mix(in srgb, var(--accent) 20%, transparent)', fontSize: '0.82rem', color: 'var(--sg-t2)', lineHeight: 1.6, fontFamily: "'Inter', sans-serif" }}>💡 O valor varia conforme o número de acompanhantes — nossa equipe entrará em contato com o valor final.</motion.p>
                    )}
                  </AnimatePresence>
                </div>}

                {/* Dados do piloto */}
                <div style={{ marginBottom: '2rem' }}>
                  <p style={{ ...labelStyle, color: 'var(--accent)', marginBottom: '1.5rem', fontSize: '0.65rem' }}>— Dados do Piloto</p>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1rem' }}>
                    <div style={{ gridColumn: '1 / -1' }}>
                      <Field label="Nome Completo" required error={errors.nome} fieldRef={el => { fieldRefs.current['nome'] = el }}>
                        <Input value={data.nome} onChange={v => set('nome', v)} placeholder="Seu nome completo" mask="nome" error={!!errors.nome} shakeNonce={shakeNonce} />
                      </Field>
                    </div>
                    <Field label="Email" required error={errors.email} fieldRef={el => { fieldRefs.current['email'] = el }}>
                      <Input value={data.email} onChange={v => set('email', v)} type="email" placeholder="email@exemplo.com" error={!!errors.email} shakeNonce={shakeNonce} />
                    </Field>
                    <Field label="WhatsApp" required error={errors.whatsapp} fieldRef={el => { fieldRefs.current['whatsapp'] = el }}>
                      <Input value={data.whatsapp} onChange={v => set('whatsapp', v)} placeholder="(11) 99999-9999" mask="whatsapp" error={!!errors.whatsapp} shakeNonce={shakeNonce} />
                    </Field>
                    <Field label="Nacionalidade" required error={errors.nacionalidade} fieldRef={el => { fieldRefs.current['nacionalidade'] = el }}>
                      <CountrySelect value={data.nacionalidade} onChange={v => set('nacionalidade', v)} error={!!errors.nacionalidade} shakeNonce={shakeNonce} />
                    </Field>
                    <Field label="CPF" required error={errors.cpf} fieldRef={el => { fieldRefs.current['cpf'] = el }}>
                      <Input value={data.cpf} onChange={v => set('cpf', v)} placeholder="000.000.000-00" mask="cpf" error={!!errors.cpf} shakeNonce={shakeNonce} />
                    </Field>
                    <Field label="Estado Civil" required error={errors.estadoCivil} fieldRef={el => { fieldRefs.current['estadoCivil'] = el }}>
                      <Select value={data.estadoCivil} onChange={v => set('estadoCivil', v)} options={['Solteiro(a)', 'Casado(a)', 'Divorciado(a)', 'Viúvo(a)', 'União Estável']} error={!!errors.estadoCivil} shakeNonce={shakeNonce} />
                    </Field>
                    <Field label="RG" required error={errors.rg} fieldRef={el => { fieldRefs.current['rg'] = el }}>
                      <Input value={data.rg} onChange={v => set('rg', v)} placeholder="00.000.000-0" mask="rg" error={!!errors.rg} shakeNonce={shakeNonce} />
                    </Field>
                    <Field label="Órgão Emissor" required error={errors.orgaoEmissor} fieldRef={el => { fieldRefs.current['orgaoEmissor'] = el }}>
                      <Input value={data.orgaoEmissor} onChange={v => set('orgaoEmissor', v)} placeholder="Ex: SSP/SP" error={!!errors.orgaoEmissor} shakeNonce={shakeNonce} />
                    </Field>
                    <Field label="Tamanho da Camiseta" required error={errors.tamanhoCamiseta} fieldRef={el => { fieldRefs.current['tamanhoCamiseta'] = el }}>
                      <Select value={data.tamanhoCamiseta} onChange={v => set('tamanhoCamiseta', v)} options={TAMANHOS_CAMISETA} error={!!errors.tamanhoCamiseta} shakeNonce={shakeNonce} />
                    </Field>
                  </div>
                </div>

                {/* Endereço */}
                <div style={{ marginBottom: '2rem' }}>
                  <p style={{ ...labelStyle, color: 'var(--accent)', marginBottom: '1.5rem', fontSize: '0.65rem' }}>— Endereço</p>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1rem' }}>
                    <div style={{ gridColumn: '1 / -1' }}>
                      <Field label="Endereço" required error={errors.endereco} fieldRef={el => { fieldRefs.current['endereco'] = el }}>
                        <Input value={data.endereco} onChange={v => set('endereco', v)} placeholder="Rua, Avenida..." error={!!errors.endereco} shakeNonce={shakeNonce} />
                      </Field>
                    </div>
                    <Field label="Número" required error={errors.numero} fieldRef={el => { fieldRefs.current['numero'] = el }}>
                      <Input value={data.numero} onChange={v => set('numero', v)} placeholder="123" error={!!errors.numero} shakeNonce={shakeNonce} />
                    </Field>
                    <Field label="Complemento"><Input value={data.complemento} onChange={v => set('complemento', v)} placeholder="Apto, bloco..." /></Field>
                    <Field label="Bairro" required error={errors.bairro} fieldRef={el => { fieldRefs.current['bairro'] = el }}>
                      <Input value={data.bairro} onChange={v => set('bairro', v)} placeholder="Seu bairro" error={!!errors.bairro} shakeNonce={shakeNonce} />
                    </Field>
                    <Field label="CEP" required error={errors.cep} fieldRef={el => { fieldRefs.current['cep'] = el }}>
                      <Input value={data.cep} onChange={v => set('cep', v)} placeholder="00000-000" mask="cep" error={!!errors.cep} shakeNonce={shakeNonce} />
                    </Field>
                    <div style={{ gridColumn: '1 / -1' }}>
                      <Field label="Estado" required error={errors.estado} fieldRef={el => { fieldRefs.current['estado'] = el }}>
                        <StateSelect value={data.estado} onChange={v => set('estado', v)} error={!!errors.estado} shakeNonce={shakeNonce} />
                      </Field>
                    </div>
                  </div>
                </div>

                {/* Acompanhante principal */}
                <AnimatePresence>
                  {data.tipoInscricao === 'dupla' && (
                    <motion.div key="acomp-principal" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }} style={{ overflow: 'visible', marginBottom: '1rem' }} ref={el => { fieldRefs.current['acompanhante'] = el }}>
                      <p style={{ ...labelStyle, color: 'var(--accent)', marginBottom: '0.35rem', fontSize: '0.65rem' }}>— Acompanhante</p>
                      <p style={{ fontSize: '0.78rem', color: 'var(--sg-t2)', fontFamily: "'Inter', sans-serif", marginBottom: '1rem' }}>{couple ? 'Dados da segunda pessoa do pacote casal. O RG é obrigatório.' : `Você pode adicionar até ${LIMITE_ACOMPANHANTES_ADICIONAIS} acompanhantes adicionais, além do principal. O RG do acompanhante principal é obrigatório; para os adicionais, é opcional (ex: filhos que ainda não possuem documento).`}</p>
                      <BlocoAcompanhante titulo={couple ? 'Segunda pessoa' : 'Acompanhante Principal'} data={data.acompanhante} onChange={setAcomp} rgObrigatorio />
                      <AnimatePresence>
                        {errors.acompanhante && (
                          <motion.span initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} style={errorTextStyle}>
                            <AlertCircle size={11} /> {errors.acompanhante}
                          </motion.span>
                        )}
                      </AnimatePresence>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Adicionais */}
                <AnimatePresence>
                  {data.tipoInscricao === 'dupla' && !couple && (
                    <motion.div key="adicionais" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ marginBottom: '2rem' }}>
                      <AnimatePresence>
                        {data.acompanhantesAdicionais.map((ac, i) => (
                          <div key={i} style={{ marginTop: '1rem' }}>
                            <BlocoAcompanhante titulo={`Acompanhante Adicional ${i + 1}`} data={ac} onChange={(f, v) => setAdicional(i, f, v)} onRemove={() => removeAdicional(i)} />
                          </div>
                        ))}
                      </AnimatePresence>
                      {data.acompanhantesAdicionais.length < LIMITE_ACOMPANHANTES_ADICIONAIS ? (
                        <motion.button type="button" onClick={addAdicional} whileHover={{ scale: 1.01 }} whileTap={{ scale: 0.98 }} style={{ marginTop: '1rem', width: '100%', padding: '0.875rem', border: '1.5px dashed var(--sg-line)', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', transition: 'border-color 0.2s, color 0.2s', color: 'var(--sg-t2)', fontFamily: "'Space Mono', monospace", fontSize: '0.65rem', fontWeight: 700, letterSpacing: '0.15em', textTransform: 'uppercase' as const }} onMouseEnter={e => { const el = e.currentTarget as HTMLElement; el.style.borderColor = 'var(--accent)'; el.style.color = 'var(--accent)' }} onMouseLeave={e => { const el = e.currentTarget as HTMLElement; el.style.borderColor = 'var(--sg-line)'; el.style.color = 'var(--sg-t2)' }}>
                          <Plus size={14} /> Adicionar acompanhante adicional ({data.acompanhantesAdicionais.length}/{LIMITE_ACOMPANHANTES_ADICIONAIS})
                        </motion.button>
                      ) : (
                        <div style={{ marginTop: '1rem', width: '100%', padding: '0.875rem', border: '1.5px dashed var(--sg-line)', background: 'var(--sg-surface-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '0.5rem', color: 'var(--sg-t3)', fontFamily: "'Space Mono', monospace", fontSize: '0.65rem', fontWeight: 700, letterSpacing: '0.15em', textTransform: 'uppercase' as const }}>
                          Limite de {LIMITE_ACOMPANHANTES_ADICIONAIS} acompanhantes adicionais atingido
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Como chegou */}
                <div style={{ marginBottom: '2.5rem' }}>
                  <p style={{ ...labelStyle, color: 'var(--accent)', marginBottom: '1rem', fontSize: '0.65rem' }}>— Outros</p>
                  <Field label="Como chegou até nós" required error={errors.comoChegou} fieldRef={el => { fieldRefs.current['comoChegou'] = el }}>
                    <Select value={data.comoChegou} onChange={v => { set('comoChegou', v); if (v !== 'Outro') set('comoChegouOutro', '') }} options={['Instagram', 'Indicação', 'Outro']} error={!!errors.comoChegou} shakeNonce={shakeNonce} />
                  </Field>
                  <AnimatePresence>
                    {data.comoChegou === 'Outro' && (
                      <motion.div initial={{ opacity: 0, height: 0, marginTop: 0 }} animate={{ opacity: 1, height: 'auto', marginTop: '1rem' }} exit={{ opacity: 0, height: 0, marginTop: 0 }} style={{ overflow: 'hidden' }}>
                        <Field label="Por favor, especifique" required error={errors.comoChegouOutro} fieldRef={el => { fieldRefs.current['comoChegouOutro'] = el }}>
                          <Input value={data.comoChegouOutro} onChange={v => set('comoChegouOutro', v)} placeholder="Ex: Pesquisa no Google" error={!!errors.comoChegouOutro} shakeNonce={shakeNonce} />
                        </Field>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Exibição de Erro e Botões */}
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '1rem' }}>
                  <AnimatePresence>
                    {erroValidacao && (
                      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#ef4444', fontSize: '0.8rem', fontFamily: "'Inter', sans-serif" }}>
                        <AlertCircle size={14} /> {erroValidacao}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <motion.button type="button" onClick={nextStep} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', padding: '1rem 2.5rem', background: 'var(--accent)', color: 'var(--sg-surface)', border: 'none', cursor: 'pointer', fontFamily: "'Space Mono', monospace", fontWeight: 700, fontSize: '0.75rem', letterSpacing: '0.15em', textTransform: 'uppercase' as const, transition: 'background 0.2s' }} onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--accent-d)' }} onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'var(--accent)' }}>
                    Próximo <ArrowRight size={15} />
                  </motion.button>
                </div>
              </motion.div>
            )}

            {/* ══ STEP 1 — Veículo ═════════════════════════════ */}
            {step === 1 && (
              <motion.div key="step1" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}>
                <p style={{ ...labelStyle, color: 'var(--accent)', marginBottom: '2rem', fontSize: '0.65rem' }}>{isJet ? '— Jet e habilitação' : '— Veículo'}</p>

                {!isJet && (<>
                {/* Pergunta inicial */}
                <div style={{ marginBottom: '2rem' }} ref={el => { fieldRefs.current['temVeiculo'] = el }}>
                  <p style={{ ...labelStyle, marginBottom: '1rem' }}>Você tem UTV, Quadriciclo ou 4x4? {requiredStar}</p>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: '1rem' }}>
                    {[
                      { value: 'sim', label: 'Sim, tenho veículo próprio', sub: 'Vou levar meu UTV, Quadriciclo ou 4x4' },
                      { value: 'nao', label: 'Não, preciso alugar um', sub: 'Nossa equipe vai te orientar sobre a locação' },
                    ].map(opt => (
                      <button key={opt.value} type="button" onClick={() => { set('temVeiculo', opt.value); setErrors(p => ({ ...p, temVeiculo: '' })) }} style={{ padding: '1.25rem', cursor: 'pointer', textAlign: 'left', transition: 'all 0.25s', border: `2px solid ${data.temVeiculo === opt.value ? 'var(--accent)' : errors.temVeiculo ? '#ef4444' : 'var(--sg-line)'}`, background: data.temVeiculo === opt.value ? 'color-mix(in srgb, var(--accent) 5%, transparent)' : 'var(--sg-surface)' }}>
                        <p style={{ fontFamily: "'Montserrat', sans-serif", fontWeight: 700, fontSize: '0.9rem', color: data.temVeiculo === opt.value ? 'var(--accent)' : 'var(--sg-t1)', marginBottom: '0.3rem' }}>{opt.label}</p>
                        <p style={{ fontSize: '0.78rem', color: 'var(--sg-t2)', fontFamily: "'Inter', sans-serif" }}>{opt.sub}</p>
                      </button>
                    ))}
                  </div>
                  <AnimatePresence>
                    {errors.temVeiculo && (
                      <motion.span initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} style={errorTextStyle}>
                        <AlertCircle size={11} /> {errors.temVeiculo}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>

                {/* Campos de CNH — aparecem tanto em "Sim" quanto em "Não" (locação também exige CNH) */}
                <AnimatePresence>
                  {(data.temVeiculo === 'sim' || data.temVeiculo === 'nao') && (
                    <motion.div key="cnh-fields" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }} style={{ overflow: 'hidden' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1rem', marginBottom: '1rem', paddingTop: '0.5rem' }}>
                        <Field label="Número da CNH" required error={errors.numeroCnh} fieldRef={el => { fieldRefs.current['numeroCnh'] = el }}>
                          <Input value={data.numeroCnh} onChange={v => set('numeroCnh', v)} placeholder="Número da CNH" mask="cnh" error={!!errors.numeroCnh} shakeNonce={shakeNonce} />
                        </Field>
                        <Field label="Validade da CNH" required error={errors.validadeCnh} fieldRef={el => { fieldRefs.current['validadeCnh'] = el }}>
                          <Input type="date" value={data.validadeCnh} onChange={v => set('validadeCnh', v)} error={!!errors.validadeCnh} shakeNonce={shakeNonce} />
                        </Field>
                        <div ref={el => { fieldRefs.current['docCnh'] = el }}>
                          <FileInput label="Documento da CNH" required value={data.docCnh} onChange={f => set('docCnh', f)} error={!!errors.docCnh} />
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Campos condicionais — só aparecem se a resposta for "Sim" (dados do veículo próprio) */}
                <AnimatePresence>
                  {data.temVeiculo === 'sim' && (
                    <motion.div key="veiculo-fields" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }} style={{ overflow: 'hidden' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
                        <Field label="Modelo do UTV, Quadriciclo ou 4x4" required error={errors.modeloVeiculo} fieldRef={el => { fieldRefs.current['modeloVeiculo'] = el }}>
                          <Input value={data.modeloVeiculo} onChange={v => set('modeloVeiculo', v)} placeholder="Ex: Can-Am Maverick X3 ou Toyota Hilux" error={!!errors.modeloVeiculo} shakeNonce={shakeNonce} />
                        </Field>
                        <Field label="Ano de Fabricação" required error={errors.anoVeiculo} fieldRef={el => { fieldRefs.current['anoVeiculo'] = el }}>
                          <Input value={data.anoVeiculo} onChange={v => set('anoVeiculo', v)} placeholder="Ex: 2023" mask="ano" error={!!errors.anoVeiculo} shakeNonce={shakeNonce} />
                        </Field>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
                        <FileInput label="Documento do veículo" value={data.docVeiculo} onChange={f => set('docVeiculo', f)} />
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Campos condicionais — só aparecem se a resposta for "Não" (locação) */}
                <AnimatePresence>
                  {data.temVeiculo === 'nao' && (
                    <motion.div key="locacao-fields" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }} style={{ overflow: 'hidden' }}>
                      <div style={{ marginBottom: '1.5rem', paddingTop: '0.5rem' }} ref={el => { fieldRefs.current['tipoLocacao'] = el }}>
                        <p style={{ ...labelStyle, marginBottom: '1rem' }}>Precisa alugar um Quadriciclo ou um UTV? {requiredStar}</p>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: '1rem' }}>
                          {[
                            { value: 'quadriciclo', label: 'Quadriciclo', sub: 'Alugar 1 quadriciclo' },
                            { value: 'utv', label: 'UTV', sub: 'Alugar 1 UTV' },
                            { value: 'personalizado', label: 'Personalizado', sub: 'Mais de um, ou os dois tipos' },
                          ].map(opt => (
                            <button key={opt.value} type="button" onClick={() => { set('tipoLocacao', opt.value); setErrors(p => ({ ...p, tipoLocacao: '' })) }} style={{ padding: '1.25rem', cursor: 'pointer', textAlign: 'left', transition: 'all 0.25s', border: `2px solid ${data.tipoLocacao === opt.value ? 'var(--accent)' : errors.tipoLocacao ? '#ef4444' : 'var(--sg-line)'}`, background: data.tipoLocacao === opt.value ? 'color-mix(in srgb, var(--accent) 5%, transparent)' : 'var(--sg-surface)' }}>
                              <p style={{ fontFamily: "'Montserrat', sans-serif", fontWeight: 700, fontSize: '0.9rem', color: data.tipoLocacao === opt.value ? 'var(--accent)' : 'var(--sg-t1)', marginBottom: '0.3rem' }}>{opt.label}</p>
                              <p style={{ fontSize: '0.78rem', color: 'var(--sg-t2)', fontFamily: "'Inter', sans-serif" }}>{opt.sub}</p>
                            </button>
                          ))}
                        </div>
                        <AnimatePresence>
                          {errors.tipoLocacao && (
                            <motion.span initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} style={errorTextStyle}>
                              <AlertCircle size={11} /> {errors.tipoLocacao}
                            </motion.span>
                          )}
                        </AnimatePresence>
                      </div>

                      <AnimatePresence>
                        {data.tipoLocacao === 'personalizado' && (
                          <motion.div key="personalizado-fields" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }} style={{ overflow: 'hidden' }}>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '2rem', padding: '1.25rem', background: 'var(--sg-surface-2)', border: '1px solid var(--sg-line)', marginBottom: '1rem' }}>
                              <QuantityStepper label="Quadriciclos" value={data.qtdQuadriciclos} onChange={v => set('qtdQuadriciclos', v)} />
                              <QuantityStepper label="UTVs" value={data.qtdUtvs} onChange={v => set('qtdUtvs', v)} />
                              <div style={{ flex: 1, minWidth: '220px' }}>
                                <label style={labelStyle}>Observações (opcional)</label>
                                <textarea
                                  value={data.observacaoLocacao}
                                  onChange={e => set('observacaoLocacao', e.target.value)}
                                  placeholder="Ex: preciso de 2 UTVs e 1 quadriciclo para o fim de semana todo"
                                  rows={2}
                                  style={{ ...inputStyle, resize: 'vertical', fontFamily: "'Inter', sans-serif" }}
                                />
                              </div>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.div>
                  )}
                </AnimatePresence>

                </>)}
                {/* Destinos de mar: jet ski, dono do jet e habilitação de motonauta */}
                {isJet && (
                  <>
                    <div style={{ marginBottom: '2rem' }} ref={el => { fieldRefs.current['jetDono'] = el }}>
                      <p style={{ ...labelStyle, marginBottom: '1rem' }}>O jet ski está em nome de quem? {requiredStar}</p>
                      <OptionCards value={data.jetDono} error={!!errors.jetDono} onPick={v => { set('jetDono', v); setErrors(p => ({ ...p, jetDono: '' })) }} options={[
                        { value: 'proprio', label: 'Está no meu nome', sub: 'O documento do jet é seu' },
                        { value: 'terceiro', label: 'Está em nome de outra pessoa ou empresa', sub: 'Vamos pedir os dados de quem é o dono' },
                      ]} />
                      <ErrorText msg={errors.jetDono} />
                    </div>

                    <AnimatePresence>
                      {data.jetDono === 'terceiro' && (
                        <Reveal key="titular">
                          <div style={{ marginBottom: '1.5rem' }} ref={el => { fieldRefs.current['jetTitular'] = el }}>
                            <p style={{ ...labelStyle, marginBottom: '1rem' }}>O dono do jet é {requiredStar}</p>
                            <OptionCards min={200} value={data.jetTitular} error={!!errors.jetTitular} onPick={v => { set('jetTitular', v); set('titularDoc', ''); setErrors(p => ({ ...p, jetTitular: '' })) }} options={[
                              { value: 'pf', label: 'Pessoa física' },
                              { value: 'pj', label: 'Pessoa jurídica' },
                            ]} />
                            <ErrorText msg={errors.jetTitular} />
                          </div>
                          {data.jetTitular && (
                            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1rem', marginBottom: '1.5rem' }}>
                              <Field label={data.jetTitular === 'pf' ? 'Nome do dono' : 'Razão social'} required error={errors.titularNome} fieldRef={el => { fieldRefs.current['titularNome'] = el }}>
                                <Input value={data.titularNome} onChange={v => set('titularNome', v)} placeholder={data.jetTitular === 'pf' ? 'Nome completo' : 'Nome da empresa'} error={!!errors.titularNome} shakeNonce={shakeNonce} />
                              </Field>
                              <Field label={data.jetTitular === 'pf' ? 'CPF do dono' : 'CNPJ'} required error={errors.titularDoc} fieldRef={el => { fieldRefs.current['titularDoc'] = el }}>
                                <Input value={data.titularDoc} onChange={v => set('titularDoc', data.jetTitular === 'pf' ? v : v.replace(/\D/g, '').slice(0, 14))} placeholder={data.jetTitular === 'pf' ? '000.000.000-00' : 'Só números'} mask={data.jetTitular === 'pf' ? 'cpf' : undefined} error={!!errors.titularDoc} shakeNonce={shakeNonce} />
                              </Field>
                            </div>
                          )}
                        </Reveal>
                      )}
                    </AnimatePresence>

                    <p style={{ ...labelStyle, color: 'var(--accent)', margin: '2.5rem 0 1.25rem', fontSize: '0.65rem' }}>— Jet ski</p>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
                      <Field label="Marca" required error={errors.marcaJet} fieldRef={el => { fieldRefs.current['marcaJet'] = el }}>
                        <Input value={data.marcaJet} onChange={v => set('marcaJet', v)} placeholder="Ex: Sea-Doo, Yamaha, Kawasaki" error={!!errors.marcaJet} shakeNonce={shakeNonce} />
                      </Field>
                      <Field label="Modelo" required error={errors.modeloJet} fieldRef={el => { fieldRefs.current['modeloJet'] = el }}>
                        <Input value={data.modeloJet} onChange={v => set('modeloJet', v)} placeholder="Ex: GTX 170" error={!!errors.modeloJet} shakeNonce={shakeNonce} />
                      </Field>
                      <Field label="Ano" required error={errors.anoJet} fieldRef={el => { fieldRefs.current['anoJet'] = el }}>
                        <Input value={data.anoJet} onChange={v => set('anoJet', v)} placeholder="Ex: 2023" mask="ano" error={!!errors.anoJet} shakeNonce={shakeNonce} />
                      </Field>
                      <Field label="Número de inscrição na Marinha" required error={errors.inscricaoJet} fieldRef={el => { fieldRefs.current['inscricaoJet'] = el }}>
                        <Input value={data.inscricaoJet} onChange={v => set('inscricaoJet', v)} placeholder="Está no documento do jet" error={!!errors.inscricaoJet} shakeNonce={shakeNonce} />
                      </Field>
                    </div>
                    <div style={{ marginBottom: '1rem' }} ref={el => { fieldRefs.current['docJet'] = el }}>
                      <FileInput label="Documento do jet ski" required value={data.docJet} onChange={f => set('docJet', f)} error={!!errors.docJet} />
                      <ErrorText msg={errors.docJet} />
                    </div>

                    <p style={{ ...labelStyle, color: 'var(--accent)', margin: '2.5rem 0 1.25rem', fontSize: '0.65rem' }}>— Habilitação de motonauta (Arrais)</p>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
                      <Field label="Número da habilitação" required error={errors.numeroArrais} fieldRef={el => { fieldRefs.current['numeroArrais'] = el }}>
                        <Input value={data.numeroArrais} onChange={v => set('numeroArrais', v)} placeholder="Número da CHA" error={!!errors.numeroArrais} shakeNonce={shakeNonce} />
                      </Field>
                      <Field label="Validade" required error={errors.validadeArrais} fieldRef={el => { fieldRefs.current['validadeArrais'] = el }}>
                        <Input type="date" value={data.validadeArrais} onChange={v => set('validadeArrais', v)} error={!!errors.validadeArrais} shakeNonce={shakeNonce} />
                      </Field>
                    </div>
                    <div style={{ marginBottom: '1rem' }} ref={el => { fieldRefs.current['docArrais'] = el }}>
                      <FileInput label="Habilitação de motonauta" required value={data.docArrais} onChange={f => set('docArrais', f)} error={!!errors.docArrais} />
                      <ErrorText msg={errors.docArrais} />
                    </div>
                  </>
                )}

                {/* Caixa de confirmação — sempre visível, independente da resposta acima */}
                <div style={{ marginTop: '1.5rem', marginBottom: '2.5rem' }} ref={el => { fieldRefs.current['confirmacao'] = el }}>
                  <ShakeWrap error={!!errors.confirmacao} shakeNonce={shakeNonce}>
                    <div onClick={() => { set('confirmacao', !data.confirmacao); setErrors(p => ({ ...p, confirmacao: '' })) }} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.875rem', cursor: 'pointer', padding: '1.25rem', transition: 'all 0.2s', border: `1.5px solid ${data.confirmacao ? 'var(--accent)' : errors.confirmacao ? '#ef4444' : 'var(--sg-line)'}`, background: data.confirmacao ? 'color-mix(in srgb, var(--accent) 4%, transparent)' : 'var(--sg-surface)' }}>
                      <div style={{ width: '1.1rem', height: '1.1rem', flexShrink: 0, marginTop: '2px', border: `2px solid ${data.confirmacao ? 'var(--accent)' : 'var(--sg-line)'}`, background: data.confirmacao ? 'var(--accent)' : 'var(--sg-surface)', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s' }}>
                        {data.confirmacao && <Check size={10} color="#fff" strokeWidth={3} />}
                      </div>
                      <span style={{ fontSize: '0.875rem', color: 'var(--sg-t2)', lineHeight: 1.7, fontFamily: "'Inter', sans-serif" }}>Confirmo que as informações fornecidas são verdadeiras e que estou ciente das regras do evento.<span style={{ color: 'var(--accent)' }}> *</span></span>
                    </div>
                  </ShakeWrap>
                  <AnimatePresence>
                    {errors.confirmacao && (
                      <motion.span initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} style={errorTextStyle}>
                        <AlertCircle size={11} /> {errors.confirmacao}
                      </motion.span>
                    )}
                  </AnimatePresence>
                </div>

                <AnimatePresence>
                  {erroValidacao && (
                    <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#ef4444', fontSize: '0.8rem', fontFamily: "'Inter', sans-serif", marginBottom: '1rem', justifyContent: 'flex-end' }}>
                      <AlertCircle size={14} /> {erroValidacao}
                    </motion.div>
                  )}
                </AnimatePresence>

                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <BtnVoltar onClick={prevStep} />
                  <motion.button type="button" onClick={nextStep} whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.97 }} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', padding: '1rem 2.5rem', background: 'var(--accent)', color: 'var(--sg-surface)', border: 'none', cursor: 'pointer', fontFamily: "'Space Mono', monospace", fontWeight: 700, fontSize: '0.75rem', letterSpacing: '0.15em', textTransform: 'uppercase' as const, transition: 'background 0.2s' }} onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--accent-d)' }} onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = 'var(--accent)' }}>
                    Próximo <ArrowRight size={15} />
                  </motion.button>
                </div>
              </motion.div>
            )}
            {/* ══ STEP 2 — Revisão ══════════════════════════════ */}
            {step === 2 && (
              <motion.div key="step2" initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 }} transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}>
                <div style={{ marginBottom: '2rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <p style={{ ...labelStyle, color: 'var(--accent)', fontSize: '0.65rem', margin: 0 }}>— Dados Pessoais</p>
                    <button type="button" onClick={() => setStep(0)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--sg-t2)', fontFamily: "'Space Mono', monospace", fontSize: '0.6rem', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase' as const, textDecoration: 'underline' }}>Editar</button>
                  </div>
                  <div style={{ border: '1px solid var(--sg-line)', padding: '1.25rem' }}>
                    <RevisaoLinha label="Tipo" value={data.tipoInscricao === 'individual' ? 'Piloto Individual' : 'Piloto + Acompanhante'} />
                    <RevisaoLinha label="Nome" value={data.nome} />
                    <RevisaoLinha label="Email" value={data.email} />
                    <RevisaoLinha label="WhatsApp" value={data.whatsapp} />
                    <RevisaoLinha label="Nacionalidade" value={data.nacionalidade} />
                    <RevisaoLinha label="CPF" value={data.cpf} />
                    <RevisaoLinha label="RG" value={data.rg} />
                    <RevisaoLinha label="Estado Civil" value={data.estadoCivil} />
                    <RevisaoLinha label="Tamanho da Camiseta" value={data.tamanhoCamiseta} />
                    <RevisaoLinha label="Endereço" value={[data.endereco, data.numero, data.complemento, data.bairro, data.estado, data.cep].filter(Boolean).join(', ')} />
                    {data.tipoInscricao === 'dupla' && <RevisaoLinha label="Acompanhantes" value={`${totalAcomp} pessoa${totalAcomp !== 1 ? 's' : ''}`} />}
                    <RevisaoLinha label="Como nos encontrou" value={data.comoChegou === 'Outro' ? `Outro: ${data.comoChegouOutro}` : data.comoChegou} />
                  </div>
                </div>

                <div style={{ marginBottom: '2rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
                    <p style={{ ...labelStyle, color: 'var(--accent)', fontSize: '0.65rem', margin: 0 }}>{isJet ? '— Jet e habilitação' : '— Veículo'}</p>
                    <button type="button" onClick={() => setStep(1)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--sg-t2)', fontFamily: "'Space Mono', monospace", fontSize: '0.6rem', fontWeight: 700, letterSpacing: '0.1em', textTransform: 'uppercase' as const, textDecoration: 'underline' }}>Editar</button>
                  </div>
                  <div style={{ border: '1px solid var(--sg-line)', padding: '1.25rem' }}>
                    {isJet && (
                      <>
                        <RevisaoLinha label="Jet em nome de" value={data.jetDono === 'proprio' ? 'Você' : data.titularNome} />
                        {data.jetDono === 'terceiro' && <RevisaoLinha label={data.jetTitular === 'pf' ? 'CPF do dono' : 'CNPJ'} value={data.titularDoc} />}
                        <RevisaoLinha label="Jet" value={[data.marcaJet, data.modeloJet, data.anoJet].filter(Boolean).join(' · ')} />
                        <RevisaoLinha label="Inscrição" value={data.inscricaoJet} />
                        <RevisaoLinha label="Doc. do jet" value={data.docJet?.name || ''} />
                        <RevisaoLinha label="Habilitação" value={data.numeroArrais} />
                        <RevisaoLinha label="Validade" value={data.validadeArrais.split('-').reverse().join('/')} />
                        <RevisaoLinha label="Doc. da habilitação" value={data.docArrais?.name || ''} />
                      </>
                    )}
                    {!isJet && <RevisaoLinha label="Veículo próprio" value={data.temVeiculo === 'sim' ? 'Sim' : data.temVeiculo === 'nao' ? 'Não — locação' : ''} />}
                    {(data.temVeiculo === 'sim' || data.temVeiculo === 'nao') && (
                      <>
                        <RevisaoLinha label="CNH" value={data.numeroCnh} />
                        <RevisaoLinha label="Validade da CNH" value={data.validadeCnh.split('-').reverse().join('/')} />
                        <RevisaoLinha label="Doc. CNH" value={data.docCnh?.name || ''} />
                      </>
                    )}
                    {data.temVeiculo === 'sim' && (
                      <>
                        <RevisaoLinha label="Modelo" value={data.modeloVeiculo} />
                        <RevisaoLinha label="Ano" value={data.anoVeiculo} />
                        <RevisaoLinha label="Doc. Veículo" value={data.docVeiculo?.name || ''} />
                      </>
                    )}
                    {data.temVeiculo === 'nao' && (
                      <>
                        <RevisaoLinha label="Deseja alugar" value={data.tipoLocacao === 'quadriciclo' ? 'Quadriciclo' : data.tipoLocacao === 'utv' ? 'UTV' : data.tipoLocacao === 'personalizado' ? 'Personalizado' : ''} />
                        {data.tipoLocacao === 'personalizado' && (
                          <>
                            {data.qtdQuadriciclos > 0 && <RevisaoLinha label="Qtd. Quadriciclos" value={String(data.qtdQuadriciclos)} />}
                            {data.qtdUtvs > 0 && <RevisaoLinha label="Qtd. UTVs" value={String(data.qtdUtvs)} />}
                            <RevisaoLinha label="Observações" value={data.observacaoLocacao} />
                          </>
                        )}
                      </>
                    )}
                  </div>
                </div>

                <div style={{ padding: '1.25rem', background: 'color-mix(in srgb, var(--accent) 6%, transparent)', border: '1px solid color-mix(in srgb, var(--accent) 20%, transparent)', marginBottom: '2rem' }}>
                  <p style={{ fontSize: '0.875rem', color: 'var(--sg-t2)', lineHeight: 1.7, fontFamily: "'Inter', sans-serif" }}>✅ Ao finalizar, nossa equipe entrará em contato com o <strong style={{ color: 'var(--sg-t1)' }}>valor final</strong> baseado no número de acompanhantes e com as instruções de pagamento.</p>
                </div>

                <AnimatePresence>
                  {erroEnvio && (
                    <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', color: '#ef4444', fontSize: '0.8rem', fontFamily: "'Inter', sans-serif", marginBottom: '1rem', justifyContent: 'flex-end' }}>
                      <AlertCircle size={14} /> {erroEnvio}
                    </motion.div>
                  )}
                </AnimatePresence>

                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <BtnVoltar onClick={prevStep} />
                  <motion.button type="button" onClick={handleEnviar} disabled={enviando} whileHover={enviando ? {} : { scale: 1.02 }} whileTap={enviando ? {} : { scale: 0.97 }} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.6rem', padding: '1rem 2.5rem', background: enviando ? 'var(--accent-d)' : 'var(--accent)', color: 'var(--sg-surface)', border: 'none', cursor: enviando ? 'default' : 'pointer', fontFamily: "'Space Mono', monospace", fontWeight: 700, fontSize: '0.75rem', letterSpacing: '0.15em', textTransform: 'uppercase' as const, opacity: enviando ? 0.8 : 1, transition: 'background 0.2s' }}>
                    {enviando ? (
                      <><div style={{ width: '14px', height: '14px', border: '2px solid rgba(255,255,255,0.3)', borderTop: '2px solid #fff', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} /><style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>Enviando...</>
                    ) : <>Finalizar Inscrição <Check size={15} /></>}
                  </motion.button>
                </div>
              </motion.div>
            )}

          </AnimatePresence>
        </div>
      </section>
    </div>
  )
}

export default function ExpeditionSignup() {
  const { slug = '' } = useParams()
  const destination = getDestination(slug)
  if (!destination?.signup) return <NotFound />
  return <ExpedicaoForm key={destination.slug} destination={destination} />
}
