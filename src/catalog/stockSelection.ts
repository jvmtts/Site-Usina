import type { Produto } from '../data/produtos'

type StockOption = NonNullable<Produto['opcoesEstoque']>[number]

export type StockChoice = { color: string; size: string }

function isStructuredStockOption(option: StockOption): option is StockOption & StockChoice {
  return Boolean(option.color?.trim() && option.size?.trim())
}

export function resolveStockSelection(options: StockOption[], price: Produto['preco'], choice?: StockChoice) {
  if (!options.length || !options.every(isStructuredStockOption)) return

  const firstOption = options.find(option => option.price === price) ?? options[0]
  const colors = [...new Set(options.map(option => option.color))]
  const color = choice && colors.includes(choice.color) ? choice.color : firstOption.color
  const optionsByColor = options.filter(option => option.color === color)
  const sizes = [...new Set(optionsByColor.map(option => option.size))]
  let requestedSize = firstOption.size
  if (choice) requestedSize = choice.color === color ? choice.size : ''
  const fallbackSize = sizes.length === 1 ? sizes[0] : ''
  const size = sizes.find(value => value === requestedSize) ?? fallbackSize

  return { colors, color, sizes, size, option: optionsByColor.find(option => option.size === size) }
}

const normalizeColor = (color: string) =>
  color.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('pt-BR')
    .replace(/[^a-z0-9]+/g, ' ').trim()

const hasPhoto = (src: string) => src && !src.includes('via.placeholder.com')

export function resolveStockGallery(product: Pick<Produto, 'imagens' | 'imagensPorCor'>, color: string) {
  const colorKey = normalizeColor(color)
  const galleries = Object.entries(product.imagensPorCor ?? {})
  const variantPhotos = galleries
    .flatMap(([name, images]) => normalizeColor(name) === colorKey ? images : [])
    .filter(hasPhoto)

  if (variantPhotos.length) return [...new Set(variantPhotos)]

  const knownVariantPhotos = new Set(galleries.flatMap(([, images]) => images))
  return product.imagens.filter(src => hasPhoto(src) && !knownVariantPhotos.has(src))
}

export const sameColor = (a?: string | null, b?: string | null) =>
  Boolean(a && b && normalizeColor(a) === normalizeColor(b))

export type CatalogListing = {
  key: string
  product: Produto
  color?: string
  images: string[]
  price: Produto['preco']
  colorCount: number
}

/*
 * One catalog card per color, so shoppers see every color instead of only the first photo.
 * A color gets its own card only when it has its own photos; colors without photos are still
 * reachable on the product page. Products with fewer than two photographed colors keep one card.
 */
export function colorListings(product: Produto): CatalogListing[] {
  const generic = product.imagens.length ? product.imagens : Object.values(product.imagensPorCor ?? {})[0] ?? []
  const single = (colorCount: number): CatalogListing[] =>
    [{ key: String(product.id), product, images: generic.filter(hasPhoto), price: product.preco, colorCount }]
  const options = (product.opcoesEstoque ?? []).filter(option => option.color?.trim() && option.availableQuantity !== 0)
  const colors: string[] = []
  for (const option of options) {
    if (!colors.some(color => sameColor(color, option.color))) colors.push(option.color!)
  }
  if (colors.length < 2) return single(colors.length)

  // Every color gets its own card; a color without its own photo shows the product's general photos, after the photographed ones.
  const photographed = (color: string) => options.some(option => sameColor(option.color, color) && option.images?.some(hasPhoto))
    || Object.entries(product.imagensPorCor ?? {}).some(([name, images]) => sameColor(name, color) && images.some(hasPhoto))
  colors.sort((a, b) => Number(photographed(b)) - Number(photographed(a)))
  return colors.map(color => {
    const ofColor = options.filter(option => sameColor(option.color, color))
    const own = ofColor.flatMap(option => option.images ?? []).filter(hasPhoto)
    const byColor = Object.entries(product.imagensPorCor ?? {})
      .flatMap(([name, images]) => sameColor(name, color) ? images : []).filter(hasPhoto)
    const images = [...new Set([...own, ...byColor])]
    const prices = ofColor.map(option => option.price).filter((price): price is number => typeof price === 'number')
    return { key: product.id + '|' + normalizeColor(color), product, color,
      images: images.length ? images : generic.filter(hasPhoto),
      price: prices.length ? Math.min(...prices) : null, colorCount: colors.length }
  })
}
