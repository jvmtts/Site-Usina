// Camadas fixas fora da árvore do React: sobrevivem à troca de rota entre o índice e o destino.
import { settleWithin } from './settleWithin'

const CUT = 'cubic-bezier(.76,0,.24,1)'
const FULL = 'inset(0px 0px 0px 0px)'
const SAFETY_MS = 1500

let layer: HTMLDivElement | null = null
let closing: string | null = null
let safety: number | undefined

const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

function fixedLayer(zIndex: number) {
  const el = document.createElement('div')
  el.setAttribute('aria-hidden', 'true')
  Object.assign(el.style, { position: 'fixed', inset: '0', zIndex: String(zIndex), pointerEvents: 'none', overflow: 'hidden' })
  document.body.append(el)
  return el
}

function fadeAway(el: HTMLElement | null, duration: number) {
  if (!el) return
  el.animate([{ opacity: 1 }, { opacity: 0 }], { duration, fill: 'forwards' })
  // Timer, não .finished: numa aba em segundo plano a animação não termina e a camada ficaria no DOM.
  window.setTimeout(() => el.remove(), duration + 50)
}

/** A foto abre da faixa da linha até a tela cheia e fica na tela até `releaseOpen()`. */
export async function playOpen(from: string, src: string, position?: string): Promise<void> {
  if (reduced()) return
  releaseOpen()
  const el = fixedLayer(80)
  const img = coverImage(src, position)
  el.append(img)
  layer = el
  // Não deixa o clique sem resposta se a foto demorar: abre com o que já tiver carregado.
  await settleWithin(img.decode(), 400)
  const timing = { duration: 700, easing: CUT, fill: 'forwards' as const }
  img.animate([{ transform: 'scale(1.12)' }, { transform: 'scale(1)' }], timing)
  await el.animate([{ clipPath: from }, { clipPath: FULL }], timing).finished.catch(() => undefined)
  safety = window.setTimeout(releaseOpen, SAFETY_MS)
}

function coverImage(src: string, position?: string) {
  const img = new Image()
  img.alt = ''
  img.src = src
  Object.assign(img.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', objectFit: 'cover', objectPosition: position ?? 'center' })
  return img
}

/** Volta ao índice: a capa do destino cobre a tela e espera o índice dizer onde fica o card. */
export async function holdClose(slug: string, src: string, position?: string): Promise<void> {
  releaseOpen()
  closing = slug
  if (reduced()) return
  const el = fixedLayer(80)
  el.append(coverImage(src, position))
  layer = el
  // Sem índice montado a tempo (rede lenta, erro), a camada não fica presa.
  safety = window.setTimeout(releaseOpen, SAFETY_MS * 2)
  await el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' }).finished.catch(() => undefined)
}

/** Slug do destino de onde se está voltando; vale até `playClose` ou `releaseOpen`. */
export function pendingClose(): string | null {
  return closing
}

// Mesma curva do CUT (.76,0,.24,1), para a volta casar com a abertura.
const cut = (t: number) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2

/**
 * Inverso da abertura: a capa encolhe da tela cheia até o card, já virando a imagem do card.
 * O alvo é medido a cada quadro: se algo acima do card se mexer no meio, a capa acompanha.
 */
export async function playClose(target: () => DOMRect, cardSrc: string): Promise<void> {
  closing = null
  const el = layer
  if (!el) return
  window.clearTimeout(safety)
  // Aba em segundo plano pausa os quadros: o prazo garante que a camada sai.
  safety = window.setTimeout(releaseOpen, SAFETY_MS)
  const card = coverImage(cardSrc)
  card.style.opacity = '0'
  el.append(card)
  const duration = 650
  const start = performance.now()
  await new Promise<void>(done => {
    const frame = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const e = cut(t)
      const r = target()
      const w = window.innerWidth, h = window.innerHeight
      el.style.clipPath = `inset(${r.top * e}px ${(w - r.right) * e}px ${(h - r.bottom) * e}px ${r.left * e}px)`
      card.style.opacity = String(Math.min(1, t * 1.6))
      if (t < 1) requestAnimationFrame(frame)
      else done()
    }
    requestAnimationFrame(frame)
  })
  // O card embaixo é a mesma imagem no mesmo lugar: a camada sai sem fusão.
  el.remove()
  if (layer === el) layer = null
}

export function releaseOpen(): void {
  closing = null
  window.clearTimeout(safety)
  fadeAway(layer, 250)
  layer = null
}
