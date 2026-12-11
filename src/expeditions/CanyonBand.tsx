import { useRef } from 'react'
import { motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import { contour } from './TopoLines'

const PEAKS = [
  { cx: 150, cy: 40, rings: 6 }, { cx: 470, cy: 250, rings: 7 }, { cx: 820, cy: 20, rings: 6 },
  { cx: 1150, cy: 250, rings: 7 }, { cx: 1400, cy: 30, rings: 5 },
]
// O lago de Furnas serpenteando entre os morros; a rota do jet segue o meio dele.
const LAKE = 'M-40 150 C 160 80, 300 200, 520 135 S 880 70, 1040 140 S 1300 205, 1480 120'

/**
 * Capitólio: faixa em mapa topográfico entre a linha do tempo e as fotos.
 * Os morros em curvas de nível, o lago verde no meio e a rota do jet se traçando conforme a rolagem.
 */
export default function CanyonBand() {
  const ref = useRef<HTMLDivElement>(null)
  const route = useRef<SVGPathElement>(null)
  const head = useRef<SVGGElement>(null)
  const reduce = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 85%', 'end 35%'] })
  const drawn = useTransform(scrollYProgress, [0, 1], [0, 1])

  // A ponta da rota acompanha o traço: posição real ao longo do caminho.
  useMotionValueEvent(drawn, 'change', p => {
    const path = route.current
    if (!path || !head.current) return
    const pt = path.getPointAtLength(path.getTotalLength() * p)
    head.current.setAttribute('transform', `translate(${pt.x} ${pt.y})`)
  })

  return (
    <div ref={ref} className="canyon-band" aria-hidden="true">
      <svg viewBox="0 0 1440 280" preserveAspectRatio="xMidYMid slice">
        {PEAKS.map((p, i) => (
          <g key={i}>
            {Array.from({ length: p.rings }, (_, k) => (
              <path key={k} d={contour(p.cx, p.cy, 26 * (k + 1), k + i * 2)} className={`canyon-contour${k % 3 === 2 ? ' is-index' : ''}`} />
            ))}
          </g>
        ))}
        <path d={LAKE} className="canyon-lake" />
        <path d={LAKE} className="canyon-lake-core" />
        <path d={LAKE} className="canyon-route-base" />
        <motion.path ref={route} d={LAKE} className="canyon-route" style={{ pathLength: reduce ? 1 : drawn }} />
        <g ref={head} transform="translate(-40 150)">
          <circle r="14" className="canyon-head-ring" />
          <circle r="5" className="canyon-head" />
        </g>
      </svg>
    </div>
  )
}
