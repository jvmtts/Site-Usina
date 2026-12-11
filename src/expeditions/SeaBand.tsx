import { useRef } from 'react'
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion'

const W = 1440

/** Onda que se repete a cada `period` px: 2 larguras de tela para o deslize em loop não ter emenda. */
function wave(y: number, amp: number, period: number): string {
  let d = `M0 ${y}`
  for (let x = 0; x < W * 2; x += period) {
    d += ` Q${x + period / 4} ${y - amp} ${x + period / 2} ${y} T${x + period} ${y}`
  }
  return `${d} V200 H0 Z`
}

/** Jet com piloto visto de lado; a faixa do mar e a do cânion usam o mesmo. */
export function JetSilhouette() {
  return (
    <svg viewBox="0 0 120 50" className="sea-jet-body">
      <path d="M4 35 L94 35 Q111 34 116 27 L101 25 L74 25 L64 15 L46 15 L50 25 L22 25 Q9 27 4 35 Z" />
      <path className="sea-jet-stripe" d="M12 31 L100 31 L108 28 L20 28 Z" />
      <circle cx="59" cy="5" r="4.2" />
      <path d="M58 9 L53 23 M57 13 L68 17" strokeWidth="4" strokeLinecap="round" fill="none" />
    </svg>
  )
}

/**
 * Angra: faixa de mar entre a linha do tempo e as fotos.
 * Três camadas de onda deslizam em velocidades diferentes e um jet atravessa conforme a rolagem.
 */
export default function SeaBand() {
  const ref = useRef<HTMLDivElement>(null)
  const reduce = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start end', 'end start'] })
  const x = useTransform(scrollYProgress, [0, 1], ['-12%', '104%'])
  return (
    <div ref={ref} className="sea-band" aria-hidden="true">
      <svg className="sea-band-waves" viewBox={`0 0 ${W} 200`} preserveAspectRatio="none">
        <path className="sea-w sea-w1" d={wave(84, 18, 240)} />
        <path className="sea-w sea-w2" d={wave(106, 24, 360)} />
        <path className="sea-w sea-w3" d={wave(128, 14, 180)} />
      </svg>
      <motion.div className="sea-jet" style={reduce ? { left: '62%' } : { left: x }}>
        <span className="sea-spray"><i /><i /><i /><i /><i /></span>
        <JetSilhouette />
      </motion.div>
    </div>
  )
}
