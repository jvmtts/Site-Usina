import { META_PIXEL_ID } from '../config/meta.mjs'

type Fbq = ((...args: unknown[]) => void) & { queue?: unknown[]; loaded?: boolean; version?: string; disablePushState?: boolean }
declare global { interface Window { fbq?: Fbq; _fbq?: Fbq } }

export type MetaData = { content_ids?: string[]; content_type?: 'product'; value?: number; currency?: 'BRL'; num_items?: number }

let started = false

// Fila do pixel já pronta; o script da Meta só baixa depois que a página terminou de abrir, para não atrasar o site.
function start() {
  if (started || typeof window === 'undefined') return
  started = true
  const fbq: Fbq = (...args) => { fbq.queue!.push(args) }
  fbq.queue = []
  fbq.loaded = true
  fbq.version = '2.0'
  // O site troca de página sem recarregar: o PageView é mandado por nós, com o mesmo id do servidor.
  fbq.disablePushState = true
  window.fbq = window._fbq = fbq
  fbq('set', 'autoConfig', false, META_PIXEL_ID)
  fbq('init', META_PIXEL_ID)
  const load = () => {
    const script = document.createElement('script')
    script.async = true
    script.src = 'https://connect.facebook.net/en_US/fbevents.js'
    document.head.appendChild(script)
  }
  if (document.readyState === 'complete') setTimeout(load, 1500)
  else window.addEventListener('load', () => setTimeout(load, 1500), { once: true })
}

/** Manda o evento pelo pixel e pelo servidor (API de Conversões) com o mesmo event_id, para a Meta contar uma vez só. */
export function track(name: 'PageView' | 'ViewContent' | 'AddToCart' | 'InitiateCheckout', data: MetaData = {}) {
  start()
  const eventId = crypto.randomUUID()
  window.fbq?.('track', name, data, { eventID: eventId })
  void fetch('/api/meta-evento', {
    method: 'POST',
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, eventId, url: window.location.href, data }),
  }).catch(() => { /* sem servidor, o pixel do navegador continua valendo */ })
}

export const productData = (ids: string[], cents: number | null, items = 1): MetaData => ({
  content_ids: ids, content_type: 'product', currency: 'BRL', num_items: items, ...(cents !== null && { value: cents / 100 }),
})
