import type { Produto } from '../data/produtos'
import type { CartLine } from './types'
import { catalogPriceCents } from './cart-price.mjs'

const validId = /^[a-zA-Z0-9_-]{1,96}$/
export const cartStorageKey = 'usina.carrinho.v1'
export const cartLimit = 40
export const quantityLimit = 99

export function lineKey(line: Pick<CartLine, 'productId' | 'optionId'>) {
  return line.productId + '/' + (line.optionId ?? '')
}

export function readCart(raw: string | null): CartLine[] {
  if (!raw) return []
  try {
    const items: unknown = JSON.parse(raw)
    if (!Array.isArray(items)) return []
    const lines = new Map<string, CartLine>()
    for (const line of items.slice(0, cartLimit)) {
      if (!line || typeof line.productId !== 'string' || !validId.test(line.productId) ||
        (line.optionId !== null && (typeof line.optionId !== 'string' || !validId.test(line.optionId))) ||
        !Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > quantityLimit) continue
      const { productId, optionId, quantity } = line
      const clean = { productId, optionId, quantity }
      lines.set(lineKey(clean), clean)
    }
    return [...lines.values()]
  } catch {
    return []
  }
}

export function updateCart(cart: CartLine[], line: CartLine): CartLine[] {
  const key = lineKey(line)
  if (line.quantity <= 0) return cart.filter(item => lineKey(item) !== key)
  if (line.quantity > quantityLimit) throw new Error('O limite por item é de 99 unidades.')
  if (cart.some(item => lineKey(item) === key)) {
    return cart.map(item => lineKey(item) === key ? line : item)
  }
  if (cart.length >= cartLimit) throw new Error('Seu carrinho já tem 40 itens diferentes.')
  return [...cart, line]
}

export { catalogPriceCents }

export function findCartProduct(products: Produto[], id: string) {
  return products.find(product => String(product.id) === id) ?? products.find(product => product.aliases?.includes(id))
}

type LineMemory = { name: string; option?: string; image?: string }
const memoryKey = 'usina.carrinho.vistos.v1'

// The catalog drops sold-out items, so the cart remembers how each line looked to keep showing it as "Esgotado".
// shortcut: per-browser localStorage, so another device shows a generic name; move to the shop_cart row if that matters.
function readMemory(): Record<string, LineMemory> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(memoryKey) ?? '{}')
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, LineMemory> : {}
  } catch {
    return {}
  }
}

function remember(key: string, entry: LineMemory) {
  try {
    const memory = readMemory()
    const known = memory[key]
    if (known?.name === entry.name && known.option === entry.option && known.image === entry.image) return
    memory[key] = entry
    localStorage.setItem(memoryKey, JSON.stringify(Object.fromEntries(Object.entries(memory).slice(-80))))
  } catch {
    // Storage full or blocked: the sold-out line falls back to a generic name.
  }
}

export function describeCartLine(products: Produto[], line: CartLine) {
  const key = lineKey(line)
  const product = findCartProduct(products, line.productId)
  const option = product?.opcoesEstoque?.find(item => item.id === line.optionId)
  const validOption = line.optionId !== null ? Boolean(option) : !product?.opcoesEstoque?.length
  const inStock = Boolean(product?.disponivel && validOption)
  const cents = inStock && product ? catalogPriceCents(option ? option.price : product.preco) : null
  const images = option?.images?.length ? option.images
    : option?.color && product?.imagensPorCor?.[option.color]?.length ? product.imagensPorCor[option.color]
      : product?.imagens.length ? product.imagens : Object.values(product?.imagensPorCor ?? {}).flat()
  const image = images.find(url => url && !url.includes('via.placeholder.com'))
  if (inStock && product) remember(key, { name: product.nome, option: option?.label, image })
  const memory = inStock ? undefined : readMemory()[key]
  return {
    ...line, key, product: inStock ? product : undefined, option: inStock ? option : undefined, cents,
    image: image ?? memory?.image, soldOut: !inStock,
    name: inStock && product ? product.nome : memory?.name ?? product?.nome,
    optionLabel: inStock ? option?.label : memory?.option,
  }
}
