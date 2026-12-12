import type { Signature } from './formRoute'
import { contour } from './topo'
import { CompassRose } from './ChartGrid'

function wave(base: number, amp: number, len: number): string {
  let d = `M0 160 L0 ${base}`
  for (let x = 0; x <= 2880; x += 24) d += ` L${x} ${(base + amp * Math.sin((x / len) * Math.PI * 2)).toFixed(1)}`
  return `${d} L2880 160 Z`
}

function tread(y0: number, y1: number, dy: number): string {
  let d = ''
  for (let x = -40; x <= 1480; x += 16) {
    const t = (x + 40) / 1520
    d += `${d ? 'L' : 'M'}${x} ${(y0 + (y1 - y0) * t + 40 * Math.sin(t * 5) + dy).toFixed(1)}`
  }
  return d
}

/**
 * Fundo do formulário com o detalhe do destino, bem apagado para não brigar com os campos:
 * ondas (Angra), curvas de nível (Capitólio), carta náutica (São Sebastião), marcas de pneu (Campos), poeira (Serra Negra).
 */
export default function FormBackdrop({ signature }: { signature?: Signature }) {
  if (!signature) return null
  return (
    <div className={`sg-backdrop is-${signature}`} aria-hidden="true">
      {signature === 'mar' && (
        <svg className="sg-bd-sea" viewBox="0 0 2880 160" preserveAspectRatio="none">
          <path d={wave(70, 14, 360)} className="sg-bd-w1" />
          <path d={wave(96, 18, 480)} className="sg-bd-w2" />
          <path d={wave(122, 10, 240)} className="sg-bd-w3" />
        </svg>
      )}
      {signature === 'canion' && (
        <svg className="sg-bd-full" viewBox="0 0 1440 1400" preserveAspectRatio="xMidYMid slice">
          {[{ cx: 1320, cy: 260, n: 9 }, { cx: 90, cy: 1080, n: 8 }].map((p, i) => (
            <g key={i}>{Array.from({ length: p.n }, (_, k) => <path key={k} d={contour(p.cx, p.cy, 38 * (k + 1), k + i * 3)} className={k % 4 === 3 ? 'is-index' : undefined} />)}</g>
          ))}
        </svg>
      )}
      {signature === 'nautica' && (
        <svg className="sg-bd-full" viewBox="0 0 1440 1400" preserveAspectRatio="xMidYMid slice">
          <CompassRose x={1290} y={320} r={230} className="sg-bd-rose" />
        </svg>
      )}
      {signature === 'serra' && (
        <svg className="sg-bd-full" viewBox="0 0 1440 1400" preserveAspectRatio="xMidYMid slice">
          {[-22, 22].map(dy => (
            <g key={dy}>
              <path d={tread(180, 1220, dy)} className="sg-bd-rut" />
              <path d={tread(180, 1220, dy)} className="sg-bd-tread" />
            </g>
          ))}
        </svg>
      )}
      {signature === 'poeira' && <div className="sg-bd-dust"><i /><i /><i /><i /></div>}
    </div>
  )
}
