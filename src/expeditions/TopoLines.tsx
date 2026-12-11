import { contour } from './topo'

const PEAKS = [
  { cx: 1180, cy: 170, rings: 9, step: 34 },
  { cx: 210, cy: 760, rings: 7, step: 40 },
]

/** Capitólio: curvas de nível dos cânions por cima da foto da abertura, se desenhando e girando devagar. */
export default function TopoLines() {
  return (
    <svg className="dest-topo" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {PEAKS.map((p, i) => (
        <g key={i} className="dest-topo-peak" style={{ transformOrigin: `${p.cx}px ${p.cy}px` }}>
          {Array.from({ length: p.rings }, (_, k) => (
            <path key={k} d={contour(p.cx, p.cy, p.step * (k + 1), k + i * 3)} pathLength={1}
              className={k % 4 === 3 ? 'is-index' : undefined} style={{ animationDelay: `${.4 + k * .12}s` }} />
          ))}
        </g>
      ))}
    </svg>
  )
}
