import type { CatalogState } from '../catalog/catalogContext'
import type { Produto } from '../data/produtos'
import type { CartLine } from './types'
import { resolveCartItem, validCartSnapshot } from './cart-availability.mjs'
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
      const snapshot = validCartSnapshot(line.snapshot)
      const clean = snapshot ? { productId, optionId, quantity, snapshot } : { productId, optionId, quantity }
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
    return cart.map(item => lineKey(item) === key ? { ...line, snapshot: line.snapshot ?? item.snapshot } : item)
  }
  if (cart.length >= cartLimit) throw new Error('Seu carrinho já tem 40 itens diferentes.')
  return [...cart, line]
}

export { catalogPriceCents }

type LineMemory = { name: string; option?: string; image?: string }
const memoryKey = 'usina.carrinho.vistos.v1'

// Preserva a apresentação de carrinhos antigos que ainda não têm dados salvos na conta.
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

export function stockQuantityLabel(quantity: number) {
  return quantity === 1 ? 'Só 1 disponível' : 'Só ' + quantity + ' disponíveis'
}

export function describeCartLine(products: Produto[], line: CartLine, status: CatalogState['status']) {
  const item = resolveCartItem(products, line.productId, line.optionId)
  const { product, option, inStock, availableQuantity, cents } = item
  const key = lineKey(line)
  const former = line.snapshot ? undefined : readMemory()[key]
  const saved = validCartSnapshot(line.snapshot ?? (former && { ...former, variant: former.option }))
  const name = product?.nome ?? saved?.name
  const variant = option?.label ?? saved?.variant
  const images = [
    ...(option?.images ?? []),
    ...(option?.color ? product?.imagensPorCor?.[option.color] ?? [] : []),
    saved?.image,
    ...(product?.imagens ?? []),
  ]
  const image = images.find(candidate => candidate && validCartSnapshot({ name, image: candidate })?.image)
  const snapshot = validCartSnapshot({ name, variant, image })
  if (!line.snapshot && inStock && snapshot) remember(key, { name: snapshot.name, option: snapshot.variant, image: snapshot.image })
  const availability = status === 'loading' ? 'checking'
    : status === 'unavailable' ? 'catalog-unavailable'
    : !inStock ? 'out-of-stock'
    : availableQuantity !== undefined && line.quantity > availableQuantity ? 'over-stock'
    : cents === null ? 'unpriced' : 'ready'
  return { ...line, ...item, key: lineKey(line), snapshot, availability }
}
