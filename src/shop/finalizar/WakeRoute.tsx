import { useEffect, useId, useLayoutEffect, useRef, type CSSProperties, type RefObject } from 'react'
import { useReducedMotion } from 'framer-motion'
import { wakePath, wakeX } from './wake'

type Layout = { cx: number; stops: number[]; top: number; amp: number; scale: number }

// The jet seen from above riding a slalom between the step buoys, leaving an orange wake behind it.
// buoys: the buoy elements in step order; count: how many steps are on screen; target: buoy the jet parks before.
export function WakeRoute({ buoys, count, target }: {
  buoys: RefObject<(HTMLElement | null)[]>
  count: number
  target: number
}) {
  const reduce = useReducedMotion()
  const clip = useId().replace(/:/g, '')
  const svg = useRef<SVGSVGElement>(null)
  const course = useRef<SVGPathElement>(null)
  const glow = useRef<SVGPathElement>(null)
  const core = useRef<SVGPathElement>(null)
  const foamLeft = useRef<SVGPathElement>(null)
  const foamRight = useRef<SVGPathElement>(null)
  const reach = useRef<SVGRectElement>(null)
  const jetPosition = useRef<SVGGElement>(null)
  const jetTurn = useRef<SVGGElement>(null)
  const layout = useRef<Layout>({ cx: 20, stops: [], top: 0, amp: 22, scale: 1.45 })
  const jetY = useRef<number | null>(null)
  const frame = useRef(0)
  const goal = useRef(target)
  const steps = useRef(count)
  steps.current = count

  // Parks just before the buoy, so the buoy itself stays readable.
  const stopY = (index: number) => {
    const { stops } = layout.current
    return (stops[Math.min(index, stops.length - 1)] ?? 0) - 44
  }

  const place = (y: number) => {
    const { cx, stops, amp, top, scale } = layout.current
    jetY.current = y
    reach.current?.setAttribute('y', String(top))
    reach.current?.setAttribute('height', String(Math.max(0, y - top)))
    const heading = -Math.atan2(wakeX(y + 4, stops, cx, amp) - wakeX(y - 4, stops, cx, amp), 8) * 180 / Math.PI
    jetPosition.current?.setAttribute('transform', `translate(${wakeX(y, stops, cx, amp).toFixed(1)} ${y.toFixed(1)}) scale(${scale})`)
    jetTurn.current?.setAttribute('transform', `rotate(${heading.toFixed(1)})`)
  }

  const measure = () => {
    const route = svg.current?.parentElement
    if (!route?.offsetHeight) return
    const origin = route.getBoundingClientRect()
    const points = (buoys.current ?? []).slice(0, steps.current).filter(Boolean).map(buoy => {
      const box = buoy!.getBoundingClientRect()
      return { x: box.left - origin.left + box.width / 2, y: box.top - origin.top + box.height / 2 }
    })
    if (!points.length) return
    const small = window.matchMedia('(max-width: 760px)').matches
    layout.current = { cx: points[0].x, stops: points.map(point => point.y), top: points[0].y - 60, amp: small ? 11 : 22, scale: small ? 1.05 : 1.45 }
    const { stops, cx, amp, top } = layout.current
    svg.current?.setAttribute('height', String(route.offsetHeight))
    for (const path of [course, glow, core]) path.current?.setAttribute('d', wakePath(stops, cx, amp, top))
    foamLeft.current?.setAttribute('d', wakePath(stops, cx, amp, top, -6))
    foamRight.current?.setAttribute('d', wakePath(stops, cx, amp, top, 6))
    if (!frame.current) place(stopY(goal.current))
  }

  const ride = (entrance: boolean) => {
    cancelAnimationFrame(frame.current)
    frame.current = 0
    if (!layout.current.stops.length) return
    if (reduce) {
      place(stopY(goal.current))
      return
    }
    const from = entrance || jetY.current === null ? layout.current.top : jetY.current
    const duration = entrance ? 1100 : 1300 + Math.abs(stopY(goal.current) - from) * 0.6
    const start = performance.now()
    svg.current?.classList.add('moving')
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration)
      const eased = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2
      // Reads the buoy each frame: sections still growing move it while the jet rides.
      place(from + (stopY(goal.current) - from) * eased)
      if (p < 1) frame.current = requestAnimationFrame(step)
      else {
        frame.current = 0
        svg.current?.classList.remove('moving')
      }
    }
    frame.current = requestAnimationFrame(step)
  }

  // Enters from above the first buoy and parks at the step that is missing.
  useLayoutEffect(() => {
    measure()
    ride(true)
    const route = svg.current?.parentElement
    const observer = new ResizeObserver(() => measure())
    if (route) observer.observe(route)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame.current)
      frame.current = 0
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => { measure() }, [count]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (goal.current === target) return
    goal.current = target
    ride(false)
  }, [target]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <svg ref={svg} className="finalizar-wake" width="1" aria-hidden="true" data-reduce={reduce || undefined}>
      <defs><clipPath id={clip}><rect ref={reach} x="-60" y="0" width="200" height="0" /></clipPath></defs>
      <path ref={course} className="finalizar-wake-course" />
      <g clipPath={`url(#${clip})`}>
        <path ref={glow} className="finalizar-wake-glow" />
        <path ref={foamLeft} className="finalizar-wake-foam" />
        <path ref={foamRight} className="finalizar-wake-foam late" />
        <path ref={core} className="finalizar-wake-core" />
      </g>
      <g ref={jetPosition}><g ref={jetTurn}><g className="finalizar-jet-bob"><g className="finalizar-jet">
        <g className="finalizar-spray">
          <circle cx="-4" cy="-18" r="2.2" style={{ '--dx': '-6px' } as CSSProperties} />
          <circle cx="4" cy="-18" r="2.2" style={{ '--dx': '6px' } as CSSProperties} />
          <circle cx="0" cy="-19" r="1.8" style={{ '--dx': '0px' } as CSSProperties} />
        </g>
        <path className="hull" d="M0 17 C5.5 12 8.2 2 8.2 -9 C8.2 -14.5 5 -17.5 0 -17.5 C-5 -17.5 -8.2 -14.5 -8.2 -9 C-8.2 2 -5.5 12 0 17Z" />
        <path className="stripe" d="M-6.6 -4 C-6 4 -3.8 10 0 14 C3.8 10 6 4 6.6 -4" />
        <rect className="seat" x="-3.4" y="-13" width="6.8" height="14" rx="3.4" />
        <path className="bar" d="M-6 4.5 H6" />
        <circle className="pilot" cx="0" cy="-1" r="3.6" />
      </g></g></g></g>
    </svg>
  )
}
