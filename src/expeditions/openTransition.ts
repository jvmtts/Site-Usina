// Camadas fixas fora da árvore do React: sobrevivem à troca de rota entre o índice e o destino.
const CUT = 'cubic-bezier(.76,0,.24,1)'
const FULL = 'inset(0px 0px 0px 0px)'
const SAFETY_MS = 1500

let layer: HTMLDivElement | null = null
let curtain: HTMLDivElement | null = null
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
  const img = new Image()
  img.alt = ''
  img.src = src
  Object.assign(img.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', objectFit: 'cover', objectPosition: position ?? 'center' })
  el.append(img)
  layer = el
  // Não deixa o clique sem resposta se a foto demorar: abre com o que já tiver carregado.
  await Promise.race([img.decode().catch(() => undefined), new Promise(r => setTimeout(r, 400))])
  const timing = { duration: 1000, easing: CUT, fill: 'forwards' as const }
  img.animate([{ transform: 'scale(1.12)' }, { transform: 'scale(1)' }], timing)
  await el.animate([{ clipPath: from }, { clipPath: FULL }], timing).finished.catch(() => undefined)
  safety = window.setTimeout(releaseOpen, SAFETY_MS)
}

/** Fusão para preto antes de voltar ao índice. */
export async function playCurtain(): Promise<void> {
  if (reduced()) return
  releaseOpen()
  const el = fixedLayer(85)
  el.style.background = '#000'
  curtain = el
  await el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 450, easing: CUT, fill: 'forwards' }).finished.catch(() => undefined)
  safety = window.setTimeout(releaseOpen, SAFETY_MS)
}

export function releaseOpen(): void {
  window.clearTimeout(safety)
  fadeAway(layer, 250)
  fadeAway(curtain, 300)
  layer = null
  curtain = null
}
