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
