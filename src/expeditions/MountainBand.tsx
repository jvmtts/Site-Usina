import { useRef } from 'react'
import { motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform } from 'framer-motion'

/** Cume da serra: linha de morros suaves, sempre a mesma (sem aleatório). */
function ridge(base: number, amp: number, seed: number): string {
  let d = `M-100 300 L-100 ${base}`
  for (let x = -100; x <= 1540; x += 20) {
    const y = base - amp * (.55 * Math.sin(x / 210 + seed) + .3 * Math.sin(x / 97 + seed * 2) + .15 * Math.sin(x / 41 + seed * 3))
    d += ` L${x} ${y.toFixed(1)}`
  }
  return `${d} L1540 300 Z`
}

/** Araucária: tronco reto e copa em andares chatos, abertos como guarda-chuva. */
function araucaria(x: number, y: number, s: number): string {
  const tier = (ty: number, w: number) => `M${x - w} ${ty} Q${x} ${ty - 9 * s} ${x + w} ${ty} Q${x} ${ty - 4 * s} ${x - w} ${ty} Z`
  return `M${x - 1.2 * s} ${y} H${x + 1.2 * s} V${y - 46 * s} H${x - 1.2 * s} Z ${tier(y - 44 * s, 22 * s)} ${tier(y - 34 * s, 17 * s)} ${tier(y - 52 * s, 13 * s)}`
}

const TREES = [[110, 262, 2.2], [190, 268, 1.6], [250, 266, 1.2], [560, 262, 2.5], [650, 268, 1.5], [940, 266, 1.8], [1020, 260, 2.4], [1100, 268, 1.3], [1340, 264, 2]]
// Trilha de terra subindo a serra; a ponta acompanha a rolagem.
const TRAIL = 'M-20 292 C 220 276, 380 290, 580 280 S 900 268, 1100 278 S 1340 262, 1460 258'

/**
 * Campos do Jordão: faixa da serra entre a linha do tempo e as fotos.
 * Camadas de morro em profundidade, neblina entre elas, araucárias na frente e a trilha off-road se traçando.
 */
export default function MountainBand() {
  const ref = useRef<HTMLDivElement>(null)
  const route = useRef<SVGPathElement>(null)
  const head = useRef<SVGGElement>(null)
  const reduce = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 85%', 'end 35%'] })
  const far = useTransform(scrollYProgress, [0, 1], [-20, 20])
  const mid = useTransform(scrollYProgress, [0, 1], [-50, 50])

  useMotionValueEvent(scrollYProgress, 'change', p => {
    const path = route.current
    if (!path || !head.current) return
    const pt = path.getPointAtLength(path.getTotalLength() * p)
    head.current.setAttribute('transform', `translate(${pt.x} ${pt.y})`)
  })

  return (
    <div ref={ref} className="mountain-band" aria-hidden="true">
      <svg viewBox="0 0 1440 300" preserveAspectRatio="xMidYMax slice">
        <motion.path d={ridge(130, 95, .4)} className="mountain-far" style={reduce ? undefined : { x: far }} />
        <rect y="140" width="1440" height="90" className="mountain-fog" />
        <motion.path d={ridge(200, 70, 2.1)} className="mountain-mid" style={reduce ? undefined : { x: mid }} />
        <rect y="200" width="1440" height="70" className="mountain-fog is-low" />
        <path d={ridge(262, 22, 4.3)} className="mountain-near" />
        <path d={TREES.map(([x, y, s]) => araucaria(x, y, s)).join(' ')} className="mountain-tree" />
        <path d={TRAIL} className="mountain-trail-base" />
        <motion.path ref={route} d={TRAIL} className="mountain-trail" style={{ pathLength: reduce ? 1 : scrollYProgress }} />
        <g ref={head} transform="translate(-20 292)">
          <circle r="14" className="canyon-head-ring" />
          <circle r="5" className="canyon-head" />
        </g>
      </svg>
    </div>
  )
}
