import { useRef } from 'react'
import { motion, useMotionValueEvent, useReducedMotion, useScroll } from 'framer-motion'
import { CompassRose } from './ChartGrid'

// Desenho livre do canal: continente embaixo à esquerda, a ilha em cima à direita.
const MAINLAND = 'M0 300 V196 C 120 182, 210 222, 330 206 S 520 236, 640 226 S 820 262, 940 300 Z'
const ISLAND = 'M640 0 C 700 44, 820 70, 940 52 S 1140 96, 1260 66 S 1400 40, 1440 58 V0 Z'
const COURSE = 'M250 198 C 470 170, 610 150, 760 128 S 1020 98, 1150 80'
// Sondagens (profundidade em metros), como numa carta.
const SOUNDINGS = [[420, 160, 9], [560, 120, 14], [700, 180, 18], [860, 150, 21], [980, 190, 24], [1100, 140, 17], [1240, 170, 12], [340, 120, 7]]

/**
 * São Sebastião × Ilhabela: faixa em carta náutica do canal, entre a linha do tempo e as fotos.
 * Isóbatas tracejadas, sondagens e a rota de um lado ao outro se traçando com a rolagem.
 */
export default function ChartBand() {
  const ref = useRef<HTMLDivElement>(null)
  const route = useRef<SVGPathElement>(null)
  const head = useRef<SVGGElement>(null)
  const reduce = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 85%', 'end 35%'] })

  useMotionValueEvent(scrollYProgress, 'change', p => {
    const path = route.current
    if (!path || !head.current) return
    const pt = path.getPointAtLength(path.getTotalLength() * p)
    head.current.setAttribute('transform', `translate(${pt.x} ${pt.y})`)
  })

  return (
    <div ref={ref} className="chart-band" aria-hidden="true">
      <svg viewBox="0 0 1440 300" preserveAspectRatio="xMidYMid slice">
        <path d={MAINLAND} className="chart-isobath" transform="translate(0 -30)" />
        <path d={MAINLAND} className="chart-isobath is-near" transform="translate(0 -14)" />
        <path d={ISLAND} className="chart-isobath" transform="translate(0 30)" />
        <path d={ISLAND} className="chart-isobath is-near" transform="translate(0 14)" />
        <path d={MAINLAND} className="chart-land" />
        <path d={ISLAND} className="chart-land" />
        {SOUNDINGS.map(([x, y, n]) => <text key={`${x}-${y}`} x={x} y={y} className="chart-sounding">{n}</text>)}
        <text x={90} y={262} className="chart-place">São Sebastião</text>
        <text x={1180} y={34} className="chart-place">Ilhabela</text>
        <CompassRose x={1330} y={210} r={44} />
        <path d={COURSE} className="chart-course-base" />
        <motion.path ref={route} d={COURSE} className="chart-course" style={{ pathLength: reduce ? 1 : scrollYProgress }} />
        <circle cx={250} cy={198} r={5} className="chart-port" />
        <circle cx={1150} cy={80} r={5} className="chart-port" />
        <g ref={head} transform="translate(250 198)">
          <circle r="14" className="canyon-head-ring" />
          <circle r="5" className="canyon-head" />
        </g>
      </svg>
    </div>
  )
}
