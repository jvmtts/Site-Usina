/** Mancha de lama: bolha irregular com pontas de respingo, sempre igual para a mesma semente. */
function splat(r: number, k: number): string {
  let d = ''
  for (let a = 0; a < 360; a += 4) {
    const t = a * Math.PI / 180
    const spike = Math.pow(Math.max(0, Math.sin(13 * t + k)), 14) * .55 + Math.pow(Math.max(0, Math.sin(7 * t + k * 2)), 20) * .35
    const rr = r * (1 + .16 * Math.sin(3 * t + k) + .08 * Math.sin(8 * t - k) + spike)
    d += `${d ? 'L' : 'M'}${(rr * Math.cos(t)).toFixed(1)} ${(rr * Math.sin(t)).toFixed(1)}`
  }
  return `${d}Z`
}

/** Gotas soltas em volta da mancha principal. */
function drops(r: number, k: number) {
  return Array.from({ length: 9 }, (_, i) => {
    const t = i * 2.4 + k
    const dist = r * (1.35 + .5 * Math.abs(Math.sin(i * 1.7 + k)))
    return { x: dist * Math.cos(t), y: dist * Math.sin(t), r: r * (.05 + .07 * Math.abs(Math.sin(i * 3.3 + k))) }
  })
}

// Onde a lama acerta a lente, longe do título (que fica embaixo à esquerda).
const SPLATS = [
  { x: 6, y: 16, r: 46, k: 1.2, delay: .5 },
  { x: 93, y: 24, r: 62, k: 3.7, delay: .75 },
  { x: 74, y: 9, r: 22, k: 5.1, delay: .9 },
  { x: 97, y: 72, r: 38, k: 2.4, delay: 1.05 },
]

/** Monte Verde: lama acertando a lente da câmera logo que a página abre, e escorrendo um pouco. */
export default function LensMud() {
  return (
    <svg className="dest-lens-mud" aria-hidden="true">
      <defs>
        <radialGradient id="lens-mud-fill">
          <stop offset="0" className="lens-mud-core" />
          <stop offset=".7" className="lens-mud-mid" />
          <stop offset="1" className="lens-mud-edge" />
        </radialGradient>
        {/* Borda orgânica e granulada, e um leve desfoque: a lama está na lente, fora de foco. */}
        <filter id="lens-mud-grain" x="-30%" y="-30%" width="160%" height="160%">
          <feTurbulence type="fractalNoise" baseFrequency=".09" numOctaves="3" seed="4" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="9" result="rough" />
          <feGaussianBlur in="rough" stdDeviation="1.1" />
        </filter>
      </defs>
      {SPLATS.map((s, i) => (
        // Sem viewBox: a mancha fica em pixels e o svg interno a posiciona em % da tela.
        <svg key={i} x={`${s.x}%`} y={`${s.y}%`} overflow="visible">
          <g filter="url(#lens-mud-grain)"><g className="lens-mud-splat" style={{ animationDelay: `${s.delay}s` }}>
            <path d={`M${-s.r * .14} ${s.r * .6} Q0 ${s.r * 2.3} ${s.r * .14} ${s.r * .6} Z`} className="lens-mud-drip" style={{ animationDelay: `${s.delay + .5}s` }} />
            <path d={splat(s.r, s.k)} fill="url(#lens-mud-fill)" />
            {drops(s.r, s.k).map((d, j) => <circle key={j} cx={d.x} cy={d.y} r={d.r} fill="url(#lens-mud-fill)" />)}
            <ellipse cx={-s.r * .3} cy={-s.r * .35} rx={s.r * .22} ry={s.r * .1} transform={`rotate(-30 ${-s.r * .3} ${-s.r * .35})`} className="lens-mud-shine" />
          </g></g>
        </svg>
      ))}
    </svg>
  )
}
