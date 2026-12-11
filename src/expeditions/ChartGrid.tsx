/** Rosa dos ventos de carta náutica: anel graduado, estrela de 8 pontas e o N. */
export function CompassRose({ x, y, r, className }: { x: number; y: number; r: number; className?: string }) {
  const ticks = Array.from({ length: 72 }, (_, i) => {
    const a = i * 5 * Math.PI / 180
    const inner = r * (i % 6 === 0 ? .86 : .93)
    return `M${(x + inner * Math.sin(a)).toFixed(1)} ${(y - inner * Math.cos(a)).toFixed(1)} L${(x + r * Math.sin(a)).toFixed(1)} ${(y - r * Math.cos(a)).toFixed(1)}`
  }).join(' ')
  const point = (deg: number, len: number, w: number) => {
    const a = deg * Math.PI / 180, s = Math.sin(a), c = Math.cos(a)
    const tip = [x + len * s, y - len * c], l = [x + w * c, y + w * s], rr = [x - w * c, y - w * s]
    return `M${tip.join(' ')} L${l.join(' ')} L${x} ${y} L${rr.join(' ')} Z`
  }
  return (
    <g className={className}>
      <circle cx={x} cy={y} r={r} className="rose-ring" />
      <circle cx={x} cy={y} r={r * .8} className="rose-ring is-thin" />
      <path d={ticks} className="rose-ticks" />
      {[45, 135, 225, 315].map(d => <path key={d} d={point(d, r * .5, r * .07)} className="rose-point is-minor" />)}
      {[0, 90, 180, 270].map(d => <path key={d} d={point(d, r * .78, r * .11)} className={`rose-point${d === 0 ? ' is-north' : ''}`} />)}
      <text x={x} y={y - r - 10} className="rose-n">N</text>
    </g>
  )
}

const LONS = ['45°27′W', '45°24′W', '45°21′W', '45°18′W']
const LATS = ['23°44′S', '23°46′S', '23°48′S']

/** São Sebastião × Ilhabela: grade de coordenadas da carta e rosa dos ventos sobre a foto da abertura. */
export default function ChartGrid() {
  return (
    <svg className="dest-chart" viewBox="0 0 1440 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {LONS.map((lon, i) => {
        const x = 180 + i * 360
        return (
          <g key={lon}>
            <path d={`M${x} 0 V900`} className="chart-grid" pathLength={1} style={{ animationDelay: `${.3 + i * .12}s` }} />
            <text x={x + 8} y={128} className="chart-label">{lon}</text>
          </g>
        )
      })}
      {LATS.map((lat, i) => {
        const y = 200 + i * 260
        return (
          <g key={lat}>
            <path d={`M0 ${y} H1440`} className="chart-grid" pathLength={1} style={{ animationDelay: `${.5 + i * .12}s` }} />
            <text x={24} y={y - 8} className="chart-label">{lat}</text>
          </g>
        )
      })}
      <CompassRose x={1210} y={300} r={120} className="dest-chart-rose" />
    </svg>
  )
}
