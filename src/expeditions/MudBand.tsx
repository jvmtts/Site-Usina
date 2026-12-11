import { useRef } from 'react'
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion'
import UtvTop from './UtvTop'

const W = 1440
const START = -80
const END = W + 80
const SCALE = 1.8
// Rodas do UtvTop ficam em ±13; escaladas, é onde passam as marcas.
const WHEEL = 13 * SCALE
/** Trajeto do UTV atravessando a lama: altura da trilha em cada x. */
const trackY = (x: number) => 130 + 22 * Math.sin(x / 230) + 8 * Math.sin(x / 97 + 1)

function track(dy: number): string {
  let d = ''
  for (let x = START; x <= END; x += 8) d += `${d ? 'L' : 'M'}${x} ${(trackY(x) + dy).toFixed(1)}`
  return d
}

// Respingos de lama ao lado das marcas, sempre nos mesmos lugares.
const SPLASH = Array.from({ length: 46 }, (_, i) => {
  const x = 40 + i * 31 + 9 * Math.sin(i * 7.3)
  const side = i % 2 ? 1 : -1
  return { x, y: trackY(x) + side * (44 + 18 * Math.abs(Math.sin(i * 3.1))), r: 1.5 + 2.5 * Math.abs(Math.sin(i * 5.7)) }
})

/**
 * Campos do Jordão: faixa de lama entre a linha do tempo e as fotos.
 * Um UTV visto de cima atravessa com a rolagem e deixa as marcas de pneu e os respingos para trás.
 */
export default function MudBand() {
  const ref = useRef<HTMLDivElement>(null)
  const reduce = useReducedMotion()
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 85%', 'end 30%'] })
  const x = useTransform(scrollYProgress, p => START + (reduce ? 1 : p) * (END - START))
  const y = useTransform(x, trackY)
  const heading = useTransform(x, v => Math.atan2(trackY(v + 4) - trackY(v - 4), 8) * 180 / Math.PI - 90)
  const reveal = useTransform(x, v => Math.max(0, v - START))

  return (
    <div ref={ref} className="mud-band" aria-hidden="true">
      <svg viewBox={`0 0 ${W} 260`} preserveAspectRatio="xMidYMid slice">
        <defs>
          <filter id="mud-relief" x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency=".011 .028" numOctaves="4" seed="7" result="noise" />
            <feDiffuseLighting in="noise" surfaceScale="3.2" className="mud-light" result="lit">
              <feDistantLight azimuth="235" elevation="36" />
            </feDiffuseLighting>
            <feComposite in="lit" in2="SourceGraphic" operator="in" />
          </filter>
          <clipPath id="mud-reveal"><motion.rect x={START} y="0" height="260" width={reveal} /></clipPath>
        </defs>
        <rect width={W} height="260" filter="url(#mud-relief)" />
        <g clipPath="url(#mud-reveal)">
          <path d={track(0)} className="mud-path" />
          {/* Cada pneu: lama empurrada nas bordas, sulco molhado e os gomos desencontrados do pneu. */}
          {[-WHEEL, WHEEL].map(dy => (
            <g key={dy}>
              <path d={track(dy - 13)} className="mud-lip" />
              <path d={track(dy + 13)} className="mud-lip" />
              <path d={track(dy)} className="mud-rut" />
              <path d={track(dy - 5)} className="mud-tread" />
              <path d={track(dy + 5)} className="mud-tread is-offset" />
            </g>
          ))}
          {SPLASH.map((s, i) => <circle key={i} cx={s.x} cy={s.y} r={s.r} className="mud-splash" />)}
        </g>
        <motion.g style={{ x, y, rotate: heading }}>
          <g className="mud-spray">
            {[0, 1, 2, 3, 4, 5].map(i => <circle key={i} cx={i % 2 ? WHEEL : -WHEEL} cy={-42} r={2.6} style={{ animationDelay: `${i * .12}s` }} />)}
          </g>
          <g transform={`scale(${SCALE})`}><UtvTop /></g>
        </motion.g>
      </svg>
    </div>
  )
}
