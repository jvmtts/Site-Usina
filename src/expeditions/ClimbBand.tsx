import { useEffect, useRef } from 'react'
import { motion, useMotionValueEvent, useReducedMotion, useScroll } from 'framer-motion'
import { contour } from './topo'
import UtvTop from './UtvTop'

// Topo da serra (o Cristo) e as curvas de nível em volta: mais juntas em cima, onde é mais íngreme.
const SUMMIT = { x: 760, y: 104 }
const RINGS = Array.from({ length: 15 }, (_, k) => ({ k, r: 30 + 30 * k + 1.6 * k * k, cx: SUMMIT.x + k * 5, cy: SUMMIT.y + 8 + k * 13 }))
// Estrada de terra em zigue-zague, do centro da cidade (embaixo) até o Alto da Serra.
const ROAD = 'M520 440 C 700 430, 870 420, 920 396 C 962 372, 930 345, 872 340 C 780 332, 640 336, 612 312 C 588 290, 622 272, 682 268 C 780 262, 872 250, 878 226 C 884 204, 836 198, 780 196 C 720 194, 662 186, 672 164 C 682 150, 744 150, SUMMIT_XY'
  .replace('SUMMIT_XY', `${SUMMIT.x} ${SUMMIT.y + 34}`)
// Postos de controle dentro de cada laço da estrada, para caberem também no celular: [x do carimbo, y do carimbo, ponto da estrada que ele marca].
const STAMPS = [
  { x: 800, y: 382, at: [948, 372] },
  { x: 700, y: 302, at: [600, 296] },
  { x: 790, y: 228, at: [880, 214] },
] as const

/**
 * Serra Negra: o mapa da subida, entre a linha do tempo e as fotos.
 * Com a rolagem, o UTV sobe a estrada de terra até o Cristo e cada posto de controle recebe o carimbo.
 */
export default function ClimbBand() {
  const ref = useRef<HTMLDivElement>(null)
  const road = useRef<SVGPathElement>(null)
  const head = useRef<SVGGElement>(null)
  const stamps = useRef<(SVGGElement | null)[]>([])
  const marks = useRef<number[]>([])
  const reduce = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 80%', 'center 35%'] })

  const place = (p: number) => {
    const path = road.current
    if (!path || !head.current) return
    const len = path.getTotalLength()
    const a = path.getPointAtLength(len * p), b = path.getPointAtLength(Math.min(len, len * p + 2))
    const angle = b.x === a.x && b.y === a.y ? 0 : Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI - 90
    head.current.setAttribute('transform', `translate(${a.x} ${a.y}) rotate(${angle})`)
    stamps.current.forEach((el, i) => el?.classList.toggle('is-in', p >= marks.current[i]))
    head.current.ownerSVGElement?.classList.toggle('is-top', p > .98)
  }

  // Em que ponto da subida fica cada posto: o trecho da estrada mais perto do carimbo.
  useEffect(() => {
    const path = road.current
    if (!path) return
    const len = path.getTotalLength()
    marks.current = STAMPS.map(({ at: [x, y] }) => {
      let best = 0, dist = Infinity
      for (let t = 0; t <= 1; t += .004) {
        const pt = path.getPointAtLength(len * t)
        const d = (pt.x - x) ** 2 + (pt.y - y) ** 2
        if (d < dist) { dist = d; best = t }
      }
      return best
    })
    place(reduce ? 1 : scrollYProgress.get())
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce])
  useMotionValueEvent(scrollYProgress, 'change', p => { if (!reduce) place(p) })

  return (
    <div ref={ref} className="climb-band" aria-hidden="true">
      <svg viewBox="0 0 1440 470" preserveAspectRatio="xMidYMid slice">
        {RINGS.map(({ k, r, cx, cy }) => <path key={k} d={contour(cx, cy, r, k)} className={k % 5 === 4 ? 'climb-contour is-index' : 'climb-contour'} />)}
        {/* Quarteirões do centro de Serra Negra, onde a subida começa. */}
        <g className="climb-town">
          {[[476, 428], [494, 446], [460, 446], [480, 412], [498, 426], [462, 462]].map(([x, y]) => <rect key={`${x}-${y}`} x={x} y={y} width="12" height="9" rx="1.5" />)}
        </g>
        <text x={456} y={398} className="climb-place">Centro</text>
        <text x={SUMMIT.x + 34} y={SUMMIT.y - 6} className="climb-place">Alto da Serra</text>
        <path d={ROAD} className="climb-road-base" />
        <motion.path ref={road} d={ROAD} className="climb-road" style={{ pathLength: reduce ? 1 : scrollYProgress }} />
        {STAMPS.map(({ x, y }, i) => (
          <g key={i} ref={el => { stamps.current[i] = el }} transform={`translate(${x} ${y}) rotate(${i % 2 ? 5 : -6}) scale(.82)`} className="climb-stamp">
            <g className="climb-stamp-ink">
              <rect x="-38" y="-17" width="76" height="34" rx="4" />
              <text y="9">{`PC 0${i + 1}`}</text>
            </g>
          </g>
        ))}
        <g transform={`translate(${SUMMIT.x} ${SUMMIT.y})`} className="climb-cristo">
          <path d="M-2.5 0 V-26 H2.5 V0 Z M-14 -21 H14 V-17 H-14 Z" />
          <circle cy="-30" r="3.6" />
        </g>
        <g className="climb-rider">
          <g ref={head} transform="translate(520 440)">
            <g className="climb-dust">{[0, 1, 2, 3].map(i => <circle key={i} cy={-26} r={9} style={{ animationDelay: `${i * .22}s` }} />)}</g>
            <UtvTop />
          </g>
        </g>
      </svg>
    </div>
  )
}
