import assert from 'node:assert/strict'
import test from 'node:test'
import { resolveStockGallery, resolveStockSelection } from '../src/catalog/stockSelection.ts'

const options = [
  { id: 'ice-m', label: 'Ice / M', price: 490, color: 'Ice', size: 'M' },
  { id: 'blue-m', label: 'Azul-Turquesa / M', price: 500, color: 'Azul-Turquesa', size: 'M' },
  { id: 'blue-g', label: 'Azul-Turquesa / G', price: 529, color: 'Azul-Turquesa', size: 'G' },
  { id: 'graphite-eg', label: 'Grafite / EG', price: null, color: 'Grafite', size: 'EG' },
]

test('selects a real default option at the model price and retains sizes across matching colors', () => {
  const initial = resolveStockSelection(options, 490)
  assert.equal(initial.option.id, 'ice-m')
  assert.deepEqual(initial.colors, ['Ice', 'Azul-Turquesa', 'Grafite'])

  const selection = resolveStockSelection(options, 490, { color: 'Azul-Turquesa', size: initial.size })
  assert.deepEqual(selection.sizes, ['M', 'G'])
  assert.equal(selection.option.id, 'blue-m')
  assert.equal(selection.option.price, 500)
})

test('clears an unavailable size when there are several choices and selects a sole valid size', () => {
  const selection = resolveStockSelection(options, 490, { color: 'Azul-Turquesa', size: 'EG' })
  assert.equal(selection.size, '')
  assert.equal(selection.option, undefined)

  const only = resolveStockSelection(options, 490, { color: 'Grafite', size: 'G' })
  assert.equal(only.size, 'EG')
  assert.equal(only.option.id, 'graphite-eg')
  assert.equal(only.option.price, null)
})

test('updates an unavailable size or color after inventory refresh', () => {
  const choice = { color: 'Azul-Turquesa', size: 'M' }
  const refreshed = options.filter(option => option.id !== 'blue-m')
  assert.equal(resolveStockSelection(refreshed, 490, choice).option.id, 'blue-g')

  const withoutColor = options.filter(option => option.color !== 'Azul-Turquesa')
  const selection = resolveStockSelection(withoutColor, 490, choice)
  assert.equal(selection.color, 'Ice')
  assert.equal(selection.option.id, 'ice-m')
})

test('leaves flat and mixed ERP options on the existing dropdown path', () => {
  const flat = { id: 'other', label: 'Outra versão', price: null }
  assert.equal(resolveStockSelection([], null), undefined)
  assert.equal(resolveStockSelection([flat], null), undefined)
  assert.equal(resolveStockSelection([...options, flat], null), undefined)
})

test('chooses color photos across spelling punctuation and excludes other colors from fallback', () => {
  const product = {
    imagens: ['ice.webp', 'general.webp', 'https://via.placeholder.com/model'],
    imagensPorCor: { Ice: ['ice.webp'], 'Azul-Turquesa': ['blue.webp'] },
  }
  assert.deepEqual(resolveStockGallery(product, 'áZUL turquesa'), ['blue.webp'])
  assert.deepEqual(resolveStockGallery(product, 'Grafite'), ['general.webp'])
  assert.deepEqual(resolveStockGallery({ ...product, imagens: ['ice.webp'] }, 'Grafite'), [])
})

test('splits a product into one listing per color, with or without its own photo', async () => {
  const { colorListings } = await import('../src/catalog/stockSelection.ts')
  const product = {
    id: 'colete', nome: 'Colete', categoria: 'Coletes', preco: 529, imagens: ['/geral.jpg'],
    imagensPorCor: { Ice: ['/ice.jpg'], 'Sand Blue': ['/sand.jpg'] },
    opcoesEstoque: [
      { id: 'ice-m', label: 'Ice / M', price: 529, color: 'Ice', size: 'M' },
      { id: 'sand-g', label: 'Sand Blue / G', price: 499, color: 'Sand Blue', size: 'G' },
      { id: 'sand-m', label: 'Sand Blue / M', price: 529, color: 'Sand Blue', size: 'M' },
      { id: 'rally-p', label: 'Rally / P', price: 529, color: 'Rally Fitas', size: 'P' },
      { id: 'gone-p', label: 'Purple / P', price: 529, color: 'Purple', size: 'P', availableQuantity: 0, images: ['/purple.jpg'] },
    ],
  }
  const listings = colorListings(product)
  assert.deepEqual(listings.map(listing => [listing.color, listing.images, listing.price, listing.colorCount]), [
    ['Ice', ['/ice.jpg'], 529, 3],
    ['Sand Blue', ['/sand.jpg'], 499, 3],
    ['Rally Fitas', ['/geral.jpg'], 529, 3],
  ])
  assert.equal(new Set(listings.map(listing => listing.key)).size, 3)

  const sizesOnly = { ...product, opcoesEstoque: [{ id: 'm', label: 'M', price: 529 }, { id: 'g', label: 'G', price: 529 }] }
  assert.deepEqual(colorListings(sizesOnly).map(listing => [listing.color, listing.colorCount]), [[undefined, 0]])
})

test('groups color and print variants that Conta Azul keeps apart', async () => {
  const { groupCatalogVariants } = await import('../server/catalog/variant-families.mjs')
  const item = (id, nome, extra = {}) => ({ id, nome, categoria: 'Acessórios', preco: 99, imagens: [], ...extra })
  const grouped = groupCatalogVariants([
    item('a', 'Cabo de atracação elastico - VERDE e AMARELO'),
    item('b', 'Cabo de atracação elastico PRETO'),
    item('c', 'Óculos 100% Accuri 2', { opcoesEstoque: [{ id: 'c1', label: 'Glow', color: 'Glow', price: 429 }] }),
    item('c2', 'Óculos 100% Accuri 2 Roy'),
    item('d', 'OCULOS 100% WATERCRAFT ACCURI 2 ROY', { preco: null }),
    item('d2', 'Óculos 100% Accuri 2 Watercraft Glow'),
    item('e', 'Colete Infantil', { opcoesEstoque: [
      { id: 'e1', label: 'Dino', price: 79 }, { id: 'e2', label: 'Padrão', price: 79 }] }),
    item('f', 'Sunga Neo', { opcoesEstoque: [{ id: 'f1', label: 'GG', price: 329 }, { id: 'f2', label: 'G1', price: 329 }] }),
  ])
  const byName = name => grouped.find(product => product.nome === name)
  assert.deepEqual(byName('Cabo de Atracação Elástico').opcoesEstoque.map(option => option.color), ['Verde e Amarelo', 'Preto'])
  assert.deepEqual(byName('Óculos 100% Accuri 2').opcoesEstoque.map(option => option.color), ['Glow', 'Roy'])
  // Same color in both models: each model keeps its own, nothing hidden.
  assert.deepEqual(byName('Óculos 100% Accuri 2 Watercraft').opcoesEstoque.map(option => option.color), ['Roy', 'Glow'])
  assert.deepEqual(byName('Colete Infantil').opcoesEstoque.map(option => option.color), ['Dino', undefined])
  assert.deepEqual(byName('Sunga Neo').opcoesEstoque.map(option => option.color), [undefined, undefined])
})

test('vests without package measures use the standard vest box', async () => {
  const { withShippingReferences } = await import('../server/catalog/shipping-references.mjs')
  const [vest, other] = withShippingReferences([
    { id: 'v', nome: 'Colete', categoria: 'Coletes', opcoesEstoque: [
      { id: 'a', label: 'Deepline / M' },
      { id: 'b', label: 'Ice / EG2', embalagem: { weightKg: 1.5, lengthCm: 50, widthCm: 40, heightCm: 11 } }] },
    { id: 'o', nome: 'Boné', categoria: 'Acessórios' },
  ])
  assert.deepEqual(vest.opcoesEstoque.map(option => option.embalagem.weightKg), [1, 1.5])
  assert.equal(vest.opcoesEstoque[0].embalagem.lengthCm, 50)
  assert.equal(other.embalagem, undefined)
})

test('reference photos and texts only fill what Conta Azul left empty', async () => {
  const { withReferenceContent } = await import('../server/catalog/reference-content.mjs')
  const product = withReferenceContent({
    sku: 'CAUSAO1', nome: 'Calção', imagens: ['/a.webp'], fichaTecnica: { Marca: 'Outra', Altura: '10 cm' },
    imagensPorCor: { Preto: ['/preto-da-equipe.webp'] },
    opcoesEstoque: [{ color: 'Amarelo Limão' }, { color: 'Preto' }, { color: 'Azul Estampado' }],
  })
  assert.deepEqual(product.imagensPorCor.Preto, ['/preto-da-equipe.webp'])
  assert.equal(product.imagensPorCor['Amarelo Limão'].length, 5)
  assert.equal(product.fichaTecnica.Marca, 'Outra')
  assert.equal(product.fichaTecnica.Tecido, 'Tactel')
  assert.match(product.descricao, /tactel/)
  assert.deepEqual(product.imagens, ['/a.webp'])
  const untouched = { sku: 'OUTRO', nome: 'X', imagens: [] }
  assert.equal(withReferenceContent(untouched), untouched)
})

test('the Camisa Lycra 703L ships in the calção box with the brand weight for its size', async () => {
  const { withShippingReferences } = await import('../server/catalog/shipping-references.mjs')
  const [camisa] = withShippingReferences([{ id: 'camisa', sku: 'CAMIS1', categoria: 'Roupas', opcoesEstoque: [
    { id: 'p', size: 'P' }, { id: 'egg', size: 'EGG' }, { id: 'pronta', size: 'M', embalagem: { weightKg: 9 } },
  ] }])
  assert.deepEqual(camisa.opcoesEstoque[0].embalagem, { weightKg: 0.32, lengthCm: 30, widthCm: 25, heightCm: 10 })
  assert.equal(camisa.opcoesEstoque[1].embalagem.weightKg, 0.5)
  assert.equal(camisa.opcoesEstoque[2].embalagem.weightKg, 9)
})

test('Accuri 2 hides Spray and Vaulter and gets photos for each listed color', async () => {
  const { withReferenceContent } = await import('../server/catalog/reference-content.mjs')
  const accuri = withReferenceContent({
    id: 'g', nome: 'Óculos 100% Accuri 2', sku: 'QUALQUER', preco: 429, imagens: [],
    imagensPorCor: { Spray: ['/x.webp'] },
    opcoesEstoque: ['Glow', 'Roy', 'Spray', 'Vaulter', 'Neon Yellow', 'Blue Reflex Blue Azul']
      .map((color, index) => ({ id: String(index), label: color, color, price: color === 'Spray' ? 99 : 429 })),
  })
  assert.deepEqual(accuri.opcoesEstoque.map(option => option.color), ['Glow', 'Roy', 'Neon Yellow', 'Blue Reflex Blue Azul'])
  assert.equal(accuri.preco, 429)
  assert.deepEqual(Object.keys(accuri.imagensPorCor).sort(),
    ['Blue Reflex Blue Azul', 'Glow', 'Neon Yellow', 'Neon Yellow Fluo Yellow Am Fluor', 'Roy', 'Superdome'])
  assert.equal(accuri.imagensPorCor.Roy.length, 3)
  const watercraft = withReferenceContent({ ...accuri, nome: 'Óculos 100% Accuri 2 Watercraft',
    opcoesEstoque: ['Roy', 'Spray', 'Vaulter'].map((color, index) => ({ id: String(index), label: color, color, price: 529 })) })
  assert.deepEqual(watercraft.opcoesEstoque.map(option => option.color), ['Roy', 'Spray', 'Vaulter'])
  assert.equal(watercraft.imagensPorCor.Roy.length, 3)
})

test('Kit Cabo groups the 2, 3 and 5 m items and gives each length its own photos', async () => {
  const { groupCatalogVariants } = await import('../server/catalog/variant-families.mjs')
  const { withReferenceContent } = await import('../server/catalog/reference-content.mjs')
  const [kit] = groupCatalogVariants([
    { id: 'a', nome: 'Kit Cabo Rebocador/ Atracador - Âncora Alfa', categoria: 'Acessórios', preco: 189.99, imagens: [],
      opcoesEstoque: [{ id: 'a2', label: '2 METROS', price: 189.99 }, { id: 'a3', label: '3 METROS', price: 189.99 }] },
    { id: 'b', nome: 'Kit Cabo Rebocador/ Atracador 5 METROS', categoria: 'Acessórios', preco: 189, imagens: [] },
  ]).map(withReferenceContent)
  assert.equal(kit.nome, 'Kit Cabo Rebocador / Atracador')
  assert.deepEqual(kit.opcoesEstoque.map(option => [option.label, option.price, option.images.length]),
    [['2 Metros', 189.99, 8], ['3 Metros', 189.99, 2], ['5 Metros', 189, 6]])
  assert.equal(kit.imagens[0], '/images/produtos/referencias/kit-cabo-2m-1.webp')
})
