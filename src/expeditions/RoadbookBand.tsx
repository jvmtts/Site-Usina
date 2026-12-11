import { useRef } from 'react'
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion'

type Note = { km: string; turn: number; cross?: number; text: string; alert?: number; flag?: boolean }

// Roadbook ilustrativo: as anotações de navegação que um rali de trilha usa, não um trajeto medido.
const NOTES: Note[] = [
  { km: '0,00', turn: 0, text: 'Largada', flag: true },
  { km: '1,20', turn: 90, cross: -90, text: 'Porteira' },
  { km: '2,85', turn: -45, text: 'Lama', alert: 2 },
  { km: '3,40', turn: 0, cross: 50, text: 'Subida forte', alert: 3 },
  { km: '5,10', turn: -90, text: 'Pedra solta', alert: 1 },
  { km: '6,75', turn: 135, cross: 0, text: 'Mirante' },
  { km: '8,30', turn: 45, cross: -60, text: 'Travessia', alert: 2 },
  { km: '9,90', turn: 0, text: 'Chegada', flag: true },
]

/** Desenho "tulipa" do roadbook: ponto de onde se vem, traço até o cruzamento e a seta para onde virar. */
function Tulip({ turn, cross }: { turn: number; cross?: number }) {
  const a = turn * Math.PI / 180
  const ex = 30 * Math.sin(a), ey = -30 * Math.cos(a)
  const head = (ang: number) => {
    const l = ang - Math.PI * .85, r = ang + Math.PI * .85
    return `M${ex} ${ey} L${(ex + 9 * Math.sin(l)).toFixed(1)} ${(ey - 9 * Math.cos(l)).toFixed(1)} M${ex} ${ey} L${(ex + 9 * Math.sin(r)).toFixed(1)} ${(ey - 9 * Math.cos(r)).toFixed(1)}`
  }
  const c = cross === undefined ? undefined : cross * Math.PI / 180
  return (
    <svg viewBox="-42 -42 84 84" className="roadbook-tulip">
      {c !== undefined && <path d={`M0 0 L${(34 * Math.sin(c)).toFixed(1)} ${(-34 * Math.cos(c)).toFixed(1)}`} className="roadbook-tulip-other" />}
      <path d={`M0 32 L0 0 L${ex.toFixed(1)} ${ey.toFixed(1)}`} className="roadbook-tulip-route" />
      <path d={head(a)} className="roadbook-tulip-route" />
      <circle cy="32" r="4.5" className="roadbook-tulip-start" />
    </svg>
  )
}

/**
 * Monte Verde: o rolo de roadbook de rali passando pela janela de leitura conforme a rolagem.
 * Cada casa tem a distância, a tulipa da manobra e a anotação de perigo.
 */
export default function RoadbookBand() {
  const ref = useRef<HTMLDivElement>(null)
  const reduce = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] })
  const x = useTransform(scrollYProgress, [0, 1], ['18%', '-58%'])
  return (
    <div ref={ref} className="roadbook-band" aria-hidden="true">
      <div className="roadbook-roller is-left" />
      <div className="roadbook-paper">
        <motion.ol className="roadbook-strip" style={reduce ? undefined : { x }}>
          {NOTES.map((n, i) => (
            <li key={i}>
              <span className="roadbook-km"><small>{String(i + 1).padStart(2, '0')}</small>{n.km}</span>
              <Tulip turn={n.turn} cross={n.cross} />
              <span className="roadbook-note">
                {n.flag && <i className="roadbook-flag" />}
                {n.alert && <b>{'!'.repeat(n.alert)}</b>}
                {n.text}
              </span>
            </li>
          ))}
        </motion.ol>
        <div className="roadbook-window" />
      </div>
      <div className="roadbook-roller is-right" />
    </div>
  )
}
