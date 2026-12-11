type Rect = { top: number; right: number; bottom: number; left: number }

const clamp = (v: number, max: number) => Math.min(max, Math.max(0, v))

/** Recorte da tela que deixa visível só o retângulo do card, de onde a foto abre. */
export function rectInset(rect: Rect, viewportWidth: number, viewportHeight: number): string {
  const top = clamp(rect.top, viewportHeight)
  const bottom = viewportHeight - clamp(rect.bottom, viewportHeight)
  const left = clamp(rect.left, viewportWidth)
  const right = viewportWidth - clamp(rect.right, viewportWidth)
  return `inset(${top}px ${right}px ${bottom}px ${left}px)`
}
