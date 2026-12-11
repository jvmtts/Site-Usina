export const HIDDEN_BAND = 'inset(50% 0px 50% 0px)'

/** Recorte que mostra a foto só na faixa da linha da lista. */
export function bandInset(rect: { top: number; bottom: number }, viewportHeight: number): string {
  const top = Math.min(viewportHeight, Math.max(0, rect.top))
  const bottom = Math.min(viewportHeight, Math.max(0, rect.bottom))
  return `inset(${top}px 0px ${viewportHeight - bottom}px 0px)`
}
