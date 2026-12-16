import { publicCatalog } from '../server/catalog/service.mjs'
import { storage } from '../server/catalog/settings.mjs'

const headers = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }

export default {
  async fetch(request) {
    if (request.method !== 'GET') return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET' } })
    try {
      // Conta Azul ids stay on the server; visitors only get the showcase.
      const { erpIds: _erpIds, ...data } = await publicCatalog(storage()) ?? {}
      if (data.products) return Response.json(data, { headers: {
        // O estoque é coletado a cada 15 min; 5 min de CDN poupa o Redis sem atrasar a vitrine de verdade.
        ...headers, 'Vercel-CDN-Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
      } })
    } catch { /* A vitrine fica indisponível até receber uma coleta válida. */ }
    return Response.json({ status: 'indisponivel' }, { status: 503, headers })
  },
}
