/** Uma curva de nível fechada: círculo deformado por senos, para parecer relevo de mapa. */
export function contour(cx: number, cy: number, r: number, k: number): string {
  let d = ''
  for (let a = 0; a <= 360; a += 6) {
    const t = a * Math.PI / 180
    const rr = r * (1 + .14 * Math.sin(3 * t + k * .45) + .07 * Math.sin(5 * t - k * .3) + .04 * Math.sin(9 * t + k))
    d += `${d ? 'L' : 'M'}${(cx + rr * Math.cos(t)).toFixed(1)} ${(cy + rr * Math.sin(t) * .72).toFixed(1)}`
  }
  return `${d}Z`
}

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
