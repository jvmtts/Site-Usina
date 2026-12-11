import { useEffect } from 'react'
import { animate, motion, useMotionValue, useReducedMotion, useTransform, type MotionValue } from 'framer-motion'

const ALTITUDE = 1628

/**
 * Campos do Jordão: painel de UTV na abertura.
 * O altímetro sobe até a altitude da cidade e o inclinômetro inclina o UTV conforme a rolagem desce a serra.
 */
export default function DashGauges({ progress }: { progress: MotionValue<number> }) {
  const reduce = useReducedMotion()
  const meters = useMotionValue(reduce ? ALTITUDE : 0)
  const altitude = useTransform(meters, m => Math.round(m).toLocaleString('pt-BR'))
  const tilt = useTransform(progress, [0, .5], [-4, -24])
  const degrees = useTransform(tilt, t => `${Math.round(Math.abs(t))}°`)

  useEffect(() => {
    if (reduce) return
    const run = animate(meters, ALTITUDE, { duration: 2.6, delay: .6, ease: [.16, 1, .3, 1] })
    return () => run.stop()
  }, [meters, reduce])

  return (
    <div className="dest-dash" aria-hidden="true">
      <div className="dest-dash-gauge">
        <svg viewBox="-50 -50 100 100" className="dest-dash-dial">
          <circle r="46" className="dest-dash-ring" />
          {Array.from({ length: 13 }, (_, i) => {
            const a = (180 + i * 15) * Math.PI / 180
            const r1 = i % 3 === 0 ? 34 : 38
            return <path key={i} d={`M${(r1 * Math.cos(a)).toFixed(1)} ${(r1 * Math.sin(a)).toFixed(1)} L${(43 * Math.cos(a)).toFixed(1)} ${(43 * Math.sin(a)).toFixed(1)}`} className="dest-dash-tick" />
          })}
          <path d="M-44 0 H44" className="dest-dash-horizon" />
          <motion.g style={reduce ? undefined : { rotate: tilt }}>
            <g className="dest-dash-utv" transform="translate(-40 -24)">
              <path d="M6 26 L12 18 L30 16 L36 6 L58 6 L66 16 L76 18 L76 26 Z" className="dest-dash-utv-body" />
              <path d="M36 6 L32 16 M58 6 L62 16" className="dest-dash-utv-cage" />
              <circle cx="20" cy="30" r="8" className="dest-dash-utv-wheel" />
              <circle cx="62" cy="30" r="8" className="dest-dash-utv-wheel" />
            </g>
          </motion.g>
        </svg>
        <p><motion.b>{degrees}</motion.b><span>Inclinação</span></p>
      </div>
      <div className="dest-dash-alt">
        <p><motion.b>{altitude}</motion.b><i>m</i></p>
        <span>Altitude</span>
      </div>
    </div>
  )
}
