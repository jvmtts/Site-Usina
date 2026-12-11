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
