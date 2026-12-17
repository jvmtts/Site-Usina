import { publicCatalog } from '../server/catalog/service.mjs'
import { storage } from '../server/catalog/settings.mjs'
import { catalogFeed } from '../server/meta.mjs'

// Feed agendado do catálogo da Meta: a Meta busca uma vez por dia.
export default {
  async fetch(request) {
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } })
    try {
      const data = await publicCatalog(storage())
      if (data?.products) return new Response(catalogFeed(data.products, new URL(request.url).origin), { headers: {
        'Content-Type': 'text/csv; charset=utf-8', 'X-Content-Type-Options': 'nosniff',
        'Vercel-CDN-Cache-Control': 'public, s-maxage=3600, stale-while-revalidate=3600',
      } })
    } catch { /* sem coleta válida do Conta Azul, a Meta tenta de novo no dia seguinte */ }
    return new Response('indisponivel\n', { status: 503, headers: { 'Cache-Control': 'no-store' } })
  },
}
