import { readFile } from 'node:fs/promises'
import type { Connect, Plugin } from 'vite'
import { withShippingReferences } from './shipping-references.mjs'

const file = new URL('../../.catalogo-local/estoque.json', import.meta.url)

export async function readLocalCatalog() {
  const snapshot = JSON.parse(await readFile(file, 'utf8'))
  if (!Array.isArray(snapshot.catalog) || !Number.isFinite(Date.parse(snapshot.updatedAt))) {
    throw new Error('Prévia de estoque inválida.')
  }
  return { products: withShippingReferences(snapshot.catalog), updatedAt: snapshot.updatedAt }
}

export function localCatalog(): Plugin {
  const serve: Connect.NextHandleFunction = async (request, response, next) => {
    if (request.url?.split('?')[0] !== '/api/catalogo') return next()
    response.setHeader('Content-Type', 'application/json; charset=utf-8')
    response.setHeader('Cache-Control', 'no-store')
    response.setHeader('X-Content-Type-Options', 'nosniff')
    if (request.method !== 'GET') {
      response.setHeader('Allow', 'GET')
      response.statusCode = 405
      response.end()
      return
    }
    try {
      response.end(JSON.stringify(await readLocalCatalog()))
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'ENOENT') {
        response.statusCode = 404
        response.end(JSON.stringify({ status: 'previsualizacao_desativada' }))
        return
      }
      response.statusCode = 503
      response.end(JSON.stringify({ status: 'indisponivel' }))
    }
  }

  return {
    name: 'usina-estoque-local',
    config: () => ({ server: { fs: { deny: ['**/.env', '**/.env.*', '**/*.{crt,pem}', '**/.git/**', '**/.catalogo-local/**'] } } }),
    configureServer(server) {
      server.middlewares.use(serve)
    },
    configurePreviewServer(server) {
      server.middlewares.use(serve)
    },
  }
}
