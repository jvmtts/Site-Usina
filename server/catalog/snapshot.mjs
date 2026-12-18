import { ownPhotos } from './own-photos.mjs'
import { withReferenceContent } from './reference-content.mjs'
import { createHash } from 'node:crypto'
import { identifier } from './conta-azul.mjs'
import { groupHydroCitrus } from './hydro-citrus.mjs'
import { productContent } from './product-content.mjs'
import { groupCatalogVariants } from './variant-families.mjs'

const sellableType = new Set(['MERCADORIA_PARA_REVENDA', 'PRODUTO_ACABADO'])
const shortText = (value, size = 180) => typeof value === 'string' ? value.trim().slice(0, size) : ''
const normalized = value => shortText(value, 240).normalize('NFD').replace(/\p{Diacritic}/gu, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const cost = product => Number.isFinite(product.estoque?.custo_medio) ? product.estoque.custo_medio : null
const stock = product => Number.isFinite(product.estoque?.quantidade_disponivel)
  ? product.estoque.quantidade_disponivel : null
const sellingPrice = (product, fallback) => {
  const value = product.estoque?.valor_venda ?? fallback
  return Number.isFinite(value) && value >= 0.005 && value <= 100_000_000 ? Math.round(value * 100) / 100 : null
}
const publicId = id => 'ca-' + createHash('sha256').update(id).digest('hex').slice(0, 24)
const active = product => product.ativo !== false && product.status !== 'INATIVO'

async function loadInBatches(items, size, operation) {
  const results = []
  for (let index = 0; index < items.length; index += size) {
    results.push(...await Promise.all(items.slice(index, index + size).map(operation)))
  }
  return results
}

const keysOf = record => new Set(normalized(record).split(' ').filter(term => term.length >= 3))
function likelySame(name, candidate) {
  const a = keysOf(name)
  const b = keysOf(candidate)
  if (a.size < 3 || b.size < 3) return false
  const joint = [...a].filter(term => b.has(term)).length
  return joint >= 3 && joint / Math.max(a.size, b.size) >= 0.72
}

const preferredCatalogCategory = new Map([
  ['ancoras', 'Âncoras'], ['ancora', 'Âncoras'], ['acessorios', 'Acessórios'],
  ['coletes', 'Coletes'], ['coletes salva vidas', 'Coletes'], ['roupas', 'Roupas'],
])

// Conta Azul sends no photo order, so the team writes 1, 2, 3… in a photo's "Descrição"; unnumbered photos keep their order, after.
const photoRank = photo => Number(String(photo?.descricao ?? '').trim().match(/^\d+/)?.[0] ?? Number.MAX_SAFE_INTEGER)
function imagesFrom(product) {
  return Array.isArray(product.imagens) ? product.imagens.toSorted((a, b) => photoRank(a) - photoRank(b)) : []
}

const technicalFields = [
  ['peso_liquido', 'Peso líquido', 'kg'],
  ['altura', 'Altura', 'cm'],
  ['largura', 'Largura', 'cm'],
  ['profundidade', 'Profundidade', 'cm'],
]

function packageFor(detail) {
  const {
    peso_bruto: weightKg, profundidade: lengthCm, largura: widthCm, altura: heightCm,
  } = detail.pesos_dimensoes ?? {}
  if (![weightKg, lengthCm, widthCm, heightCm].every(value => Number.isFinite(value) && value > 0)) return
  return { weightKg, lengthCm, widthCm, heightCm }
}

function specifications(detail) {
  const brand = shortText(detail.ecommerce?.marca?.descricao || detail.ecommerce?.marca?.nome)
  const specs = brand ? { Marca: brand } : {}
  for (const [field, label, unit] of technicalFields) {
    const value = detail.pesos_dimensoes?.[field]
    if (Number.isFinite(value) && value > 0) specs[label] = value.toLocaleString('pt-BR') + ' ' + unit
  }
  return specs
}

function variantIdsFrom(item, detail) {
  const summary = detail.formato !== 'SIMPLES' && Array.isArray(item.produtos_variacao)
    ? item.produtos_variacao.filter(child => !child?.id_produto_pai_variacao || child.id_produto_pai_variacao === item.id)
    : []
  const detailed = Array.isArray(detail.variacao?.produtos) ? detail.variacao.produtos : []
  const unique = new Map()
  for (const child of [...summary, ...detailed]) {
    if (!identifier.test(child?.id ?? '') || child.id === item.id) continue
    unique.set(child.id, { ...unique.get(child.id), ...child })
  }
  return [...unique.values()]
}

function variantLabel(child, detail) {
  const options = Array.isArray(child.opcoes) ? child.opcoes.map(option =>
    shortText(option.descricao ?? option.descricao_opcao ?? option.nome, 60)).filter(Boolean) : []
  return shortText(options.join(' / ') || detail.nome || child.nome, 130)
}

function variantAttributes(variation) {
  const types = Array.isArray(variation?.tipos) ? variation.tipos : []
  const categories = { cor: 'color', tamanho: 'size' }
  if (types.length !== 2 || new Set(types.map(type => normalized(type?.descricao))).size !== 2 ||
      !types.every(type => Object.hasOwn(categories, normalized(type?.descricao)))) return new Map()
  return new Map(types.flatMap(type => (Array.isArray(type.opcoes) ? type.opcoes : [])
    .filter(option => typeof option?.id === 'string')
    .map(option => [option.id, [categories[normalized(type.descricao)], shortText(option.descricao, 60)]])))
}

function variantDimensions(child, attributes) {
  if (!attributes.size || !Array.isArray(child.opcoes) || child.opcoes.length !== 2) return {}
  const mapped = Object.fromEntries(child.opcoes.flatMap(option => {
    const attribute = attributes.get(option?.id)
    return attribute?.[1] ? [attribute] : []
  }))
  return mapped.color && mapped.size ? mapped : {}
}

function parseBindings(bindings, manual) {
  if (typeof bindings !== 'object' || !bindings || Array.isArray(bindings)) throw new Error('Vínculos do catálogo inválidos.')
  const existing = new Set(manual.map(product => String(product.id)))
  const used = new Set()
  for (const [id, uuid] of Object.entries(bindings)) {
    if (!existing.has(id) || !identifier.test(uuid) || used.has(uuid)) throw new Error('Vínculo de produto inválido ou repetido.')
    used.add(uuid)
  }
  return used
}

export async function buildSnapshot({ client, manual, previousBindings = {}, configuredBindings = {}, imageFor = async () => null, now = new Date() }) {
  const bindings = { ...previousBindings, ...configuredBindings }
  parseBindings(configuredBindings, manual)
  const manualIDs = new Set(manual.map(product => String(product.id)))
  const legacyById = new Map(manual.map(product => [product.id, product]))
  for (const id of Object.keys(bindings)) if (!manualIDs.has(id)) delete bindings[id]
  const claimed = parseBindings(bindings, manual)
  const items = await client.list()
  const itemsById = new Map(items.map(item => [item.id, item]))

  const detailCache = new Map()
  const detailFor = id => {
    if (!detailCache.has(id)) detailCache.set(id, client.detail(id))
    return detailCache.get(id)
  }
  const reviewed = await loadInBatches(items, 6, async item => {
    const detail = await detailFor(item.id)
    return { item, detail, variants: variantIdsFrom(item, detail) }
  })
  const childIds = new Set(reviewed.flatMap(record => record.variants.map(child => child.id)))
  const details = reviewed.filter(record => !childIds.has(record.item.id))
  if (items.length && !details.length) throw new Error('Inventário sem produtos principais identificados na API.')
  const found = new Map(details.map(record => [record.item.id, record]))
  const suggestions = new Map()
  const withheld = new Set()
  const report = {
    received: items.length, examined: details.length, published: 0, linked: 0,
    recordsWithPhotoEntries: reviewed.filter(({ detail }) => imagesFrom(detail).length).length,
    review: [], withoutPrice: [], withoutPhoto: [], withoutDescription: [], unmatchedLocal: [],
  }
  const note = (item, reason) => report.review.push({
    id: item.id, sku: shortText(item.codigo), name: shortText(item.nome), reason,
  })

  for (const product of manual) {
    if (bindings[product.id]) continue
    const available = details.filter(({ item, detail }) => !claimed.has(item.id) && active(detail))
    const sku = shortText(product.sku).toUpperCase()
    const bySku = sku ? available.filter(({ item, detail }) =>
      shortText(detail.codigo_sku ?? item.codigo).toUpperCase() === sku) : []
    const exact = available.filter(({ item, detail }) =>
      normalized(detail.nome || item.nome) === normalized(product.nome))
    const matches = sku ? bySku : exact
    if (matches.length === 1) {
      const id = matches[0].item.id
      suggestions.set(id, [...(suggestions.get(id) ?? []), product])
    } else if (matches.length > 1) {
      for (const { item } of matches) withheld.add(item.id)
    } else {
      for (const { item, detail } of available) {
        if (likelySame(product.nome, detail.nome || item.nome)) withheld.add(item.id)
      }
    }
  }

  for (const [uuid, matches] of suggestions) {
    if (matches.length !== 1) withheld.add(uuid)
    if (!withheld.has(uuid)) {
      bindings[matches[0].id] = uuid
      claimed.add(uuid)
    }
  }

  const linkedSource = new Map(Object.entries(bindings).map(([id, uuid]) => [uuid, id]))
  const hiddenIds = []
  const erpIds = {}
  // Cost and exact stock per sellable id, for the team only (admin export); never part of the public catalog.
  const internals = {}
  let catalog = []
  for (const product of manual) {
    if (!bindings[product.id]) report.unmatchedLocal.push({ id: product.id, name: product.nome })
    if (!found.has(bindings[product.id])) hiddenIds.push(String(product.id))
  }

  for (const id of withheld) {
    const record = found.get(id)
    if (record && !claimed.has(id)) note(record.item, 'possível duplicata no catálogo do site')
  }

  const records = details.filter(({ item }) => claimed.has(item.id) || !withheld.has(item.id))
  const cachedImagesFor = async product => {
    const cached = []
    for (const photo of imagesFrom(product).slice(0, 5)) {
      const path = await imageFor(photo, product)
      if (path && !cached.includes(path)) cached.push(path)
    }
    return cached
  }
  const imported = await loadInBatches(records, 4, async ({ item, detail, variants }) => {
    const linkedId = linkedSource.get(item.id)
    const local = linkedId ? manual.find(product => String(product.id) === linkedId) : undefined
    const id = local?.id ?? publicId(item.id)
    if (local?.disponivel === false) return { hidden: id }
    const kind = detail.fiscal?.tipo_produto
    if (!active(detail) || (kind && !sellableType.has(kind))) {
      note(item, 'cadastro inativo ou material de uso interno')
      return { hidden: id }
    }
    const name = shortText(local?.nome || detail.nome || item.nome)
    const sku = shortText(detail.codigo_sku ?? item.codigo)
    const isGroup = variants.length > 0 || detail.formato === 'VARIACAO'
    const children = await loadInBatches(variants, 4, async child => ({
      child, detail: await detailFor(child.id),
    }))
    const options = []
    const missingPrices = []
    const attributes = variantAttributes(detail.variacao)
    for (const { child, detail: option } of children) {
      if (!active(option) || child.status === 'INATIVO' || !(stock(option) > 0)) continue
      const label = variantLabel(child, option)
      if (!label) continue
      const price = sellingPrice(option, child.valor_venda)
      const dimensions = variantDimensions(child, attributes)
      const images = await cachedImagesFor(option)
      const embalagem = packageFor(option)
      erpIds[publicId(child.id)] = child.id
      internals[publicId(child.id)] = { cost: cost(option), stock: stock(option) }
      const optionSku = shortText(option.codigo_sku ?? child.codigo_sku ?? child.codigo ?? itemsById.get(child.id)?.codigo)
      options.push({ id: publicId(child.id), label, price, availableQuantity: Math.min(99, Math.floor(stock(option))),
        ...dimensions, ...(optionSku && { sku: optionSku }),
        ...(embalagem && { embalagem }), ...(images.length && { images }) })
      if (price === null) missingPrices.push({
        id: child.id, name: name + ' · ' + label,
        sku: shortText(option.codigo_sku ?? child.codigo_sku ?? child.codigo ?? itemsById.get(child.id)?.codigo),
      })
    }
    const available = stock(detail)
    if (!name || (isGroup ? !options.length : !(available > 0))) {
      note(item, !name ? 'nome ausente' :
        isGroup ? 'sem variação com saldo confirmado' :
          available === null ? 'saldo disponível ausente na API' : 'sem saldo disponível')
      return { hidden: id }
    }
    if (!isGroup) {
      erpIds[String(id)] = item.id
      internals[String(id)] = { cost: cost(detail), stock: available }
    }
    const optionPrices = options.flatMap(option => option.price === null ? [] : [option.price])
    const price = isGroup
      ? (optionPrices.length ? Math.min(...optionPrices) : null)
      : sellingPrice(detail, item.valor_venda)
    if (!isGroup && price === null) missingPrices.push({ id: item.id, name, sku })
    report.withoutPrice.push(...missingPrices)
    const supplemental = productContent(id, normalized(detail.nome || item.nome), legacyById, normalized, options)
    const localImages = (local?.imagens ?? supplemental.images ?? [])
      .filter(src => typeof src === 'string' && !src.includes('via.placeholder.com'))
    const erpImages = await cachedImagesFor(detail)
    const copied = ownPhotos[sku.toUpperCase()] ?? []
    const images = erpImages.length ? erpImages : copied.length ? copied : localImages.length ? localImages :
      options.find(option => option.images?.length)?.images ?? []
    const erpByColor = new Map()
    for (const option of options) {
      if (option.color && option.images?.length && !erpByColor.has(option.color)) {
        erpByColor.set(option.color, option.images)
      }
    }
    const imagesByColor = { ...local?.imagensPorCor, ...Object.fromEntries(erpByColor) }
    if (!images.length && !Object.keys(imagesByColor).length && !options.some(option => option.images?.length)) {
      report.withoutPhoto.push({ id: item.id, name, sku })
    }
    const category = shortText(detail.categoria?.descricao) || 'Equipamentos'
    const resolvedCategory = ['outras', 'equipamentos'].includes(normalized(category)) ? supplemental.category || category : category
    const description = shortText(local?.descricao || detail.ecommerce?.descricao_adicional || detail.descricao, 6000)
      || supplemental.description
    if (!description) report.withoutDescription.push({ id: item.id, name, sku })
    const specs = { ...supplemental.specs, ...specifications(detail), ...local?.fichaTecnica }
    const embalagem = !isGroup && packageFor(detail)
    return {
      product: {
        ...(local && {
          variacoes: local.variacoes,
          tamanhosPorCor: local.tamanhosPorCor, lentesPorCor: local.lentesPorCor,
          linkwhatsapp: local.linkwhatsapp,
          linkWhatsapp: local.linkWhatsapp, linkMercadoLivre: local.linkMercadoLivre,
        }),
        id, nome: name, ...(sku && { sku }),
        categoria: local?.categoria ?? preferredCatalogCategory.get(normalized(resolvedCategory)) ?? resolvedCategory,
        preco: price, descricao: description || undefined, imagens: images, disponivel: true,
        imagensPorCor: Object.keys(imagesByColor).length ? imagesByColor : undefined,
        fichaTecnica: Object.keys(specs).length ? specs : undefined,
        opcoesEstoque: options.length ? options : undefined,
        ...(!isGroup && { availableQuantity: Math.min(99, Math.floor(available)) }),
        ...(embalagem && { embalagem }),
      },
    }
  })

  for (const record of imported) {
    if (record.product) catalog.push(record.product)
    else hiddenIds.push(String(record.hidden))
  }
  catalog = groupCatalogVariants(groupHydroCitrus(catalog, legacyById, normalized)).map(withReferenceContent)
  const manualOrder = new Map(manual.map((product, order) => [product.id, order]))
  catalog.sort((left, right) =>
    (manualOrder.get(left.id) ?? Infinity) - (manualOrder.get(right.id) ?? Infinity) ||
    left.nome.localeCompare(right.nome, 'pt-BR'))
  report.published = catalog.length
  report.linked = Object.keys(bindings).length
  report.review.sort((a,b) => a.name.localeCompare(b.name,'pt-BR'))
  report.withoutPrice.sort((a,b) => a.name.localeCompare(b.name,'pt-BR'))
  // Maps every id a cart line can carry (product or option) to the Conta Azul product that holds its stock.
  return { updatedAt: now.toISOString(), catalog, hiddenIds, bindings, report, erpIds, internals }
}
