export type Layout = { w: number; h: number; cx: number; amp: number; stops: number[] }

/** x do rastro na altura y: entre duas boias ele faz uma curva, alternando o lado (slalom). */
export function wakeX({ cx, amp, stops, h }: Layout, y: number): number {
  const marks = [0, ...stops, h]
  for (let i = 0; i < marks.length - 1; i++) {
    const a = marks[i], b = marks[i + 1]
    if (y <= b || i === marks.length - 2) {
      const t = b > a ? Math.min(1, Math.max(0, (y - a) / (b - a))) : 0
      return cx + (i % 2 ? -1 : 1) * amp * Math.sin(Math.PI * t)
    }
  }
  return cx
}


/** São Sebastião: rota de veleiro bordejando, em linhas retas que mudam de bordo no meio entre dois pontos. */
export function tackX({ cx, amp, stops, h }: Layout, y: number): number {
  const marks = [0, ...stops, h]
  for (let i = 0; i < marks.length - 1; i++) {
    const a = marks[i], b = marks[i + 1]
    if (y <= b || i === marks.length - 2) {
      const t = b > a ? Math.min(1, Math.max(0, (y - a) / (b - a))) : 0
      return cx + (i % 2 ? -1 : 1) * amp * (1 - Math.abs(2 * t - 1))
    }
  }
  return cx
}

/** Monte Verde: rastro de GPS, tremido como gravado no aparelho, mas cravado em cada ponto do dia. */
export function gpsX(l: Layout, y: number): number {
  const marks = [0, ...l.stops, l.h]
  const i = Math.max(0, marks.findIndex(m => m >= y) - 1)
  const a = marks[i], b = marks[i + 1] ?? l.h
  const envelope = b > a ? Math.sin(Math.PI * Math.min(1, Math.max(0, (y - a) / (b - a)))) : 0
  return wakeX(l, y) + envelope * (3.5 * Math.sin(y / 6.3) + 2 * Math.sin(y / 2.9 + 1))
}
