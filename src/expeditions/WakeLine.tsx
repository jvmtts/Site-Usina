import { useEffect, useRef, useState } from 'react'
import { motion, useTransform, type MotionValue } from 'framer-motion'
import { gpsX, tackX, wakeX, type Layout } from './wake'
import UtvTop from './UtvTop'

type Variant = 'mar' | 'canion' | 'nautica' | 'serra' | 'trilha' | 'poeira'

/** Cânion: a trilha serpenteia um pouco mais, mas a sinuosidade some em cada marco do dia. */
function lineX(l: Layout, y: number, variant: Variant): number {
  if (variant === 'nautica') return tackX(l, y)
  if (variant === 'trilha') return gpsX(l, y)
  const x = wakeX(l, y)
  if (variant !== 'canion' || !l.amp) return x
  const near = Math.abs(x - l.cx) / l.amp
  return x + near * (7 * Math.sin(y / 31) + 4 * Math.sin(y / 83))
}

/** Serra Negra: nuvens de poeira paradas no ar ao longo da estrada, sempre nos mesmos lugares. */
function dustAlong(l: Layout, variant: Variant) {
  const puffs = []
  for (let y = 10, i = 0; y < l.h; y += 26, i++) {
    const side = Math.sin(i * 2.7)
    puffs.push({ x: lineX(l, y, variant) + side * (l.cx < 20 ? 5 : 16), y, r: (l.cx < 20 ? 4 : 7) + 6 * Math.abs(Math.sin(i * 1.9)), delay: (i % 7) * .45 })
  }
  return puffs
}

function wakePath(l: Layout, variant: Variant, dx = 0): string {
  let d = ''
  for (let y = 0; y <= l.h; y += 6) d += `${d ? 'L' : 'M'}${(lineX(l, y, variant) + dx).toFixed(1)} ${y}`
  return d
}

/**
 * Linha do tempo com a assinatura do destino, descendo com a rolagem e passando pelos pontos dos dias.
 * Angra (mar): rastro de espuma do jet entre boias. Capitólio (cânion): trilha de curvas de nível.
 * São Sebastião (náutica): rota de veleiro bordejando, tracejada como numa carta.
 * Campos do Jordão (serra): um UTV visto de cima desce deixando as marcas de pneu.
 * Monte Verde (trilha): rastro de GPS em pontinhos com a seta de navegação na frente.
 * Serra Negra (poeira): estrada de terra com a poeira parada no ar e a roda levantando mais na frente.
 * Fica por cima da linha reta, que some via CSS.
 */
export default function WakeLine({ progress, variant }: { progress: MotionValue<number>; variant: Variant }) {
  const ref = useRef<SVGSVGElement>(null)
  const [l, setL] = useState<Layout>({ w: 0, h: 0, cx: 0, amp: 0, stops: [] })

  useEffect(() => {
    const box = ref.current?.parentElement
    if (!box) return
    const measure = () => {
      const top = box.getBoundingClientRect().top
      const stops = [...box.querySelectorAll('.dest-vt-dot')].map(dot => {
        const r = dot.getBoundingClientRect()
        return r.top + r.height / 2 - top
      })
      const mobile = window.matchMedia('(max-width: 760px)').matches
      setL({ w: box.clientWidth, h: box.clientHeight, cx: mobile ? 8 : box.clientWidth / 2, amp: mobile ? 10 : variant === 'canion' ? 34 : 46, stops })
    }
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [variant])

  const reach = useTransform(progress, p => p * l.h)
  const headX = useTransform(reach, y => lineX(l, y, variant))
  // UTV vira para onde a trilha vai: ângulo da tangente, apontando para baixo.
  const heading = useTransform(reach, y => -Math.atan2(lineX(l, y + 4, variant) - lineX(l, y - 4, variant), 8) * 180 / Math.PI)
  if (!l.h) return <svg ref={ref} className="dest-vt-wake" aria-hidden="true" />

  const core = wakePath(l, variant)
  const clip = `wake-reach-${variant}`
  const mobile = l.cx < 20
  const wheel = mobile ? 7 : 13
  return (
    <svg ref={ref} className="dest-vt-wake" width={l.w} height={l.h} viewBox={`0 0 ${l.w} ${l.h}`} aria-hidden="true">
      <defs>
        <clipPath id={clip}><motion.rect x="0" y="0" width={l.w} height={reach} /></clipPath>
      </defs>
      <path d={core} className="dest-vt-wake-base" />
      <g clipPath={`url(#${clip})`}>
        <path d={core} className="dest-vt-wake-glow" />
        {variant === 'mar' ? (
          <>
            <path d={wakePath(l, variant, -7)} className="dest-vt-wake-foam" />
            <path d={wakePath(l, variant, 7)} className="dest-vt-wake-foam is-late" />
          </>
        ) : variant === 'nautica' || variant === 'trilha' ? null : variant === 'poeira' ? (
          dustAlong(l, variant).map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={p.r} className="dest-vt-wake-dust" style={{ animationDelay: `${p.delay}s` }} />)
        ) : variant === 'serra' ? (
          // Marcas das rodas do UTV: sulco escuro com os gomos do pneu por cima.
          [-wheel, wheel].map(dx => (
            <g key={dx}>
              <path d={wakePath(l, variant, dx)} className="dest-vt-wake-rut" />
              <path d={wakePath(l, variant, dx)} className="dest-vt-wake-tread" />
            </g>
          ))
        ) : (
          // Curvas de nível: linhas paralelas cada vez mais apagadas dos dois lados da trilha.
          [-24, -14, 14, 24].map(dx => <path key={dx} d={wakePath(l, variant, dx)} className={`dest-vt-wake-contour${Math.abs(dx) > 20 ? ' is-far' : ''}`} />)
        )}
        {variant !== 'serra' && <path d={core} className="dest-vt-wake-core" />}
      </g>
      {variant === 'mar' && <motion.circle r="5" cx={headX} cy={reach} className="dest-vt-wake-head" />}
      {variant === 'serra' && <motion.g style={{ x: headX, y: reach, rotate: heading, scale: mobile ? .55 : 1 }}><UtvTop /></motion.g>}
      {/* Seta de navegação do GPS apontando o rumo. */}
      {variant === 'trilha' && <motion.g style={{ x: headX, y: reach, rotate: heading }}><path d="M0 12 L9 -8 L0 -3 L-9 -8 Z" className="dest-vt-wake-gps" /></motion.g>}
      {/* Roda levantando poeira na ponta da estrada. */}
      {variant === 'poeira' && (
        <motion.g style={{ x: headX, y: reach }}>
          {[0, 1, 2, 3].map(i => <circle key={i} r="7" className="dest-vt-wake-kick" style={{ animationDelay: `${i * .25}s` }} />)}
          <circle r="6" className="dest-vt-wake-head" />
        </motion.g>
      )}
      {variant === 'canion' && <motion.g style={{ x: headX, y: reach }}><path d="M0 -8 L7 5 L-7 5 Z" className="dest-vt-wake-peak" /></motion.g>}
      {/* Agulha de bússola apontando o rumo, sempre para baixo. */}
      {variant === 'nautica' && <motion.g style={{ x: headX, y: reach }}><path d="M0 9 L5 -3 L0 -9 L-5 -3 Z" className="dest-vt-wake-needle" /></motion.g>}
    </svg>
  )
}
