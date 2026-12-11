import { useEffect, useRef, useState } from 'react'
import { motion, useTransform, type MotionValue } from 'framer-motion'
import { wakeX, type Layout } from './wake'

function wakePath(l: Layout, dx = 0): string {
  let d = ''
  for (let y = 0; y <= l.h; y += 6) d += `${d ? 'L' : 'M'}${(wakeX(l, y) + dx).toFixed(1)} ${y}`
  return d
}

/**
 * Linha do tempo da Angra: o rastro de espuma do jet desce com a rolagem,
 * passando pelas boias dos dias. Fica por cima da linha reta, que some via CSS.
 */
export default function WakeLine({ progress }: { progress: MotionValue<number> }) {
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
      setL({ w: box.clientWidth, h: box.clientHeight, cx: mobile ? 8 : box.clientWidth / 2, amp: mobile ? 10 : 46, stops })
    }
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [])

  const reach = useTransform(progress, p => p * l.h)
  const headX = useTransform(reach, y => wakeX(l, y))
  if (!l.h) return <svg ref={ref} className="dest-vt-wake" aria-hidden="true" />

  const core = wakePath(l)
  return (
    <svg ref={ref} className="dest-vt-wake" width={l.w} height={l.h} viewBox={`0 0 ${l.w} ${l.h}`} aria-hidden="true">
      <defs>
        <clipPath id="wake-reach"><motion.rect x="0" y="0" width={l.w} height={reach} /></clipPath>
      </defs>
      <path d={core} className="dest-vt-wake-base" />
      <g clipPath="url(#wake-reach)">
        <path d={core} className="dest-vt-wake-glow" />
        <path d={wakePath(l, -7)} className="dest-vt-wake-foam" />
        <path d={wakePath(l, 7)} className="dest-vt-wake-foam is-late" />
        <path d={core} className="dest-vt-wake-core" />
      </g>
      <motion.circle r="5" cx={headX} cy={reach} className="dest-vt-wake-head" />
    </svg>
  )
}
