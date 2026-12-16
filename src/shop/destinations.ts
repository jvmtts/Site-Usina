// Where the login and the account pages may send the customer back to ("voltar=").
export const checkoutPath = '/finalizar'
const accountPaths = ['/conta/pedidos', '/conta/favoritos', '/conta/enderecos']
// A cart line key (productId/optionId), URL-encoded: the "Comprar agora" checkout of a single product.
const lineItem = '[a-zA-Z0-9_-]{1,128}%2F[a-zA-Z0-9_-]{0,128}'
const checkoutReturn = new RegExp('^/finalizar(?:\\?item=' + lineItem + ')?$')
// The review address before /finalizar: old emails and saved links still use it.
const formerReview = new RegExp('^/carrinho\\?etapa=revisao(?:&item=' + lineItem + ')?$')

export function isCheckoutReturn(value: string | null) {
  return Boolean(value && checkoutReturn.test(value))
}

export function safeDestination(value: string | null) {
  if (!value) return null
  if (checkoutReturn.test(value) || formerReview.test(value)) return value
  if (value === '/carrinho' || value === '/catalogo' || accountPaths.includes(value)) return value
  if (/^\/catalogo\/produto\/[a-zA-Z0-9_-]{1,128}$/.test(value)) return value
  return null
}

// "/carrinho?etapa=revisao&item=…" becomes "/finalizar?item=…"; any other cart address stays the cart.
export function checkoutFromReview(search: string) {
  const params = new URLSearchParams(search)
  if (params.get('etapa') !== 'revisao') return null
  const item = params.get('item')
  return checkoutPath + (item ? '?item=' + encodeURIComponent(item) : '')
}

// The last shopping page before the checkout, so its "Voltar" goes back there instead of a login screen.
export const returnKey = 'usina.voltar'

export function returnPlace(path: string | null) {
  if (!path || !path.startsWith('/') || path.startsWith('//') || path.startsWith('/conta') || path.startsWith(checkoutPath)) {
    return { to: '/catalogo', label: 'Voltar ao catálogo' }
  }
  if (path.startsWith('/catalogo/produto/')) return { to: path, label: 'Voltar ao produto' }
  if (path.startsWith('/catalogo')) return { to: path, label: 'Voltar ao catálogo' }
  if (path.startsWith('/carrinho')) return { to: path, label: 'Voltar ao carrinho' }
  return { to: path, label: 'Voltar ao site' }
}
