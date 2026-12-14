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

/** Volta ao índice: a página do destino desliza um pouco para baixo e some; o índice para no card deste destino. */
export async function leaveTo(slug: string, page: HTMLElement | null): Promise<void> {
  releaseOpen()
  closing = slug
  // Fundo escuro na troca: sem ele, entre uma página e outra aparece o fundo claro do site.
  document.documentElement.style.backgroundColor = '#050505'
  if (reduced() || !page) return
  await page.animate(
    [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(32px)' }],
    { duration: 280, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' },
  ).finished.catch(() => undefined)
}

/** Slug do destino de onde se está voltando, se houver. */
export function pendingClose(): string | null {
  return closing
}

/** O índice já parou no card: a volta terminou. */
export function finishClose(): void {
  closing = null
  // Depois da entrada do índice (.35s).
  window.setTimeout(() => { document.documentElement.style.backgroundColor = '' }, 500)
}

export function releaseOpen(): void {
  closing = null
  window.clearTimeout(safety)
  fadeAway(layer, 250)
  layer = null
}
