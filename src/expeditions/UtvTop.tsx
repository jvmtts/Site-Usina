/**
 * UTV visto de cima, de frente para baixo (+y), centrado em 0,0.
 * Rodas em x = ±13, que é onde as marcas de pneu passam.
 */
export default function UtvTop() {
  return (
    <g className="utv-top">
      {[[-13, -13], [13, -13], [-13, 13], [13, 13]].map(([x, y]) => (
        <rect key={`${x}${y}`} x={x - 3.5} y={y - 6.5} width="7" height="13" rx="2" className="utv-wheel" />
      ))}
      <rect x="-10" y="-22" width="20" height="44" rx="6" className="utv-body" />
      <rect x="-8" y="-9" width="16" height="17" rx="2" className="utv-cage" />
      <path d="M-8 -3 H8 M0 -9 V8" className="utv-cage-bar" />
      <rect x="-7" y="-20" width="14" height="6" rx="1.5" className="utv-bed" />
      <circle cx="-5.5" cy="19" r="1.8" className="utv-light" />
      <circle cx="5.5" cy="19" r="1.8" className="utv-light" />
    </g>
  )
}
