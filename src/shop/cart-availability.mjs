import { catalogPriceCents } from './cart-price.mjs'

function snapshotText(value, limit) {
  if (typeof value !== 'string') return undefined
  const output = value.trim()
  return output && output.length <= limit && !/[\x00-\x1f\x7f]/.test(output) ? output : undefined
}

function snapshotImage(value) {
  const path = snapshotText(value, 1200)
  if (!path || path.includes('\\')) return undefined
  if (/^data:image\/webp;base64,UklGR[A-Za-z0-9+/]+={0,2}$/.test(path)) return path
  if (/^\/api\/catalogo-imagem\?id=[a-f0-9]{64}$/.test(path)) return path
  if (/^\/(?:img|images)\//.test(path) && !/\.\.|%2e|%2f|%5c/i.test(path)) {
    const url = new URL(path, 'https://cart.invalid')
    if (!url.search && !url.hash && /\.(?:png|jpe?g|webp|avif|gif)$/i.test(url.pathname)) return url.pathname
  }
  if (!URL.canParse(path)) return undefined
  const url = new URL(path)
  if (url.protocol !== 'https:' || url.username || url.password || url.port ||
      !['http2.mlstatic.com', 'images.tcdn.com.br'].includes(url.hostname)) return undefined
  return url.href.length <= 1000 ? url.href : undefined
}

export function validCartSnapshot(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined
  const name = snapshotText(value.name, 240)
  if (!name) return undefined
  const variant = snapshotText(value.variant, 180)
  const image = snapshotImage(value.image)
  return { name, ...(variant && { variant }), ...(image && { image }) }
}

export function resolveCartItem(products, productId, optionId) {
  let product = products.find(item => String(item.id) === productId)
    ?? products.find(item => item.aliases?.includes(productId))
  let option = product?.opcoesEstoque?.find(item => item.id === (optionId ?? productId))
  if (optionId && !option && (!product || product.opcoesEstoque?.length || String(product.id) !== optionId)) {
    const matched = products.find(item => item.opcoesEstoque?.some(value => value.id === optionId) ||
      (String(item.id) === optionId && !item.opcoesEstoque?.length))
    if (matched) {
      product = matched
      option = matched.opcoesEstoque?.find(item => item.id === optionId)
    }
  }
  const validVariant = Boolean(option) || (!product?.opcoesEstoque?.length && (!optionId || String(product?.id) === optionId))
  const availableQuantity = option ? option.availableQuantity : product?.availableQuantity
  const inStock = Boolean(product?.disponivel && validVariant && (availableQuantity === undefined || availableQuantity > 0))
  const cents = inStock ? catalogPriceCents(option ? option.price : product.preco) : null
  return { product, option, inStock, cents, availableQuantity }
}
