import { useRef } from 'react'
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion'

const START = -80
const END = 1520
const TAKEOFF = 700
const LANDING = 930
const PEAK = 110

/** Altura do chão em cada x: terra ondulada, rampa de salto e rampa de pouso. */
function ground(x: number): number {
  const base = 246 + 5 * Math.sin(x / 60) + 3 * Math.sin(x / 23)
  // Rampa de saída: curva que levanta, com a traseira quase reta (como rampa de terra batida).
  if (x > 590 && x <= TAKEOFF) return base - 58 * ((x - 590) / (TAKEOFF - 590)) ** 1.8
  if (x > TAKEOFF && x < TAKEOFF + 14) return base - 58 * (1 - (x - TAKEOFF) / 14)
  // Rampa de pouso: frente curta e íngreme, descida longa e suave.
  if (x >= LANDING - 22 && x < LANDING) return base - 46 * ((x - LANDING + 22) / 22)
  if (x >= LANDING && x < 1140) return base - 46 * (1 - (x - LANDING) / 210) ** 1.4
  return base
}

/** Altura do quadri: segue o chão, menos entre a rampa e o pouso, onde faz o arco no ar. */
function rideY(x: number): number {
  if (x <= TAKEOFF || x >= LANDING) return ground(x)
  const t = (x - TAKEOFF) / (LANDING - TAKEOFF)
  const a = ground(TAKEOFF), b = ground(LANDING)
  return a + (b - a) * t - 4 * PEAK * t * (1 - t)
}

function groundPath(): string {
  let d = `M${START} 300`
  for (let x = START; x <= END; x += 6) d += ` L${x} ${ground(x).toFixed(1)}`
  return `${d} L${END} 300 Z`
}

/** Quadriciclo com piloto, de lado, virado para a direita; 0,0 é o chão entre as rodas. */
function Quad() {
  return (
    <g className="jump-quad">
      <path d="M-46 -24 L-34 -34 L-12 -35 L-6 -42 L14 -42 L22 -33 L42 -31 L48 -23 L38 -19 L-40 -19 Z" className="jump-quad-body" />
      <path d="M-8 -42 L0 -60 L9 -58 L6 -42 Z M2 -56 L24 -46" className="jump-quad-rider" />
      <circle cx="3" cy="-66" r="8" className="jump-quad-rider" />
      <circle cx="-28" cy="-13" r="13" className="jump-quad-wheel" />
      <circle cx="29" cy="-13" r="13" className="jump-quad-wheel" />
      <circle cx="-28" cy="-13" r="4" className="jump-quad-hub" />
      <circle cx="29" cy="-13" r="4" className="jump-quad-hub" />
    </g>
  )
}

/**
 * Serra Negra: faixa do salto entre a linha do tempo e as fotos.
 * O quadri anda com a rolagem, pula a rampa e pousa levantando poeira; ao fundo, o morro do Cristo e o teleférico.
 */
export default function JumpBand() {
  const ref = useRef<HTMLDivElement>(null)
  const reduce = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 85%', 'end 30%'] })
  const x = useTransform(scrollYProgress, p => START + (reduce ? .62 : p) * (END - START))
  const y = useTransform(x, rideY)
  // No ar a inclinação é amortecida e limitada: o arco é íngreme, mas o quadri só empina um pouco.
  const tilt = useTransform(x, v => {
    const deg = Math.atan2(rideY(v + 5) - rideY(v - 5), 10) * 180 / Math.PI
    return Math.max(-28, Math.min(28, v > TAKEOFF && v < LANDING ? deg * .4 : deg))
  })
  const trail = useTransform(x, v => (v > TAKEOFF + 4 && v < LANDING - 4 ? 0 : 1))
  const landDust = useTransform(x, [LANDING - 10, LANDING + 30, LANDING + 420], [0, 1, 0])
  const landScale = useTransform(x, [LANDING - 10, LANDING + 420], [.4, 2.2])

  return (
    <div ref={ref} className="jump-band" aria-hidden="true">
      <svg viewBox="0 0 1440 300" preserveAspectRatio="xMidYMax slice">
        <path d="M880 300 C 980 210, 1080 120, 1180 112 S 1380 190, 1460 250 L1460 300 Z" className="jump-hill" />
        {/* Cristo do Alto da Serra no topo do morro. */}
        <g transform="translate(1182 112)" className="jump-cristo">
          <path d="M-2.5 0 V-26 H2.5 V0 Z M-14 -21 H14 V-17 H-14 Z" />
          <circle cy="-30" r="3.6" />
        </g>
        {/* Teleférico subindo o morro. */}
        <path d="M760 236 L1150 122" className="jump-cable" />
        {[.28, .55, .8].map(t => {
          const cx = 760 + 390 * t, cy = 236 - 114 * t
          return (
            <g key={t} transform={`translate(${cx} ${cy})`} className="jump-cabin" style={{ animationDelay: `${t * 2}s` }}>
              <path d="M0 0 V9" />
              <rect x="-7" y="9" width="14" height="11" rx="2" />
            </g>
          )
        })}
        <path d={groundPath()} className="jump-ground" />
        <motion.g style={{ opacity: landDust, scale: landScale, x: LANDING + 30, y: ground(LANDING + 30) - 10 }}>
          {[-50, -24, 0, 26, 54].map((dx, i) => <circle key={i} cx={dx} cy={-Math.abs(dx) * .2} r={20 - Math.abs(dx) * .12} className="jump-dust" />)}
        </motion.g>
        <motion.g style={{ x, y, rotate: tilt }}>
          <motion.g style={{ opacity: trail }} className="jump-trail">
            {[0, 1, 2, 3, 4].map(i => <circle key={i} cx={-64} cy={-12} r={13} style={{ animationDelay: `${i * .18}s` }} />)}
          </motion.g>
          <g transform="scale(1.6)"><Quad /></g>
        </motion.g>
      </svg>
    </div>
  )
}
