// Photos and texts taken from the brand or marketplace pages the team pointed to, by Conta Azul SKU.
// They only fill gaps: anything Conta Azul already sends (photos, description, a spec) is kept as is.
// Sources: johnnbrava.com.br (calção) and useprolife.com/products/camisa-lycra-703l (camisa).
const folder = '/images/produtos/referencias/'
const photos = (prefix, total) => Array.from({ length: total }, (_, index) => folder + prefix + '-' + (index + 1) + '.webp')

const calcaoText = 'Calção pensado para práticas esportivas e versátil: serve para a náutica, caminhada, academia, corrida e bike. ' +
  'Feito em tecido tactel, tem modelagem mais curta com bolsos nas laterais e é uma peça leve e de secagem rápida.'

export const referenceContent = {
  CAUSAO1: {
    imagesByColor: {
      'Amarelo Limão': photos('causao1-amarelo', 5),
      Preto: photos('causao1-preto', 4),
      'Azul Estampado': photos('causao1-azul', 4),
    },
    description: calcaoText,
    specs: { Marca: 'Johnn Brava', Tecido: 'Tactel', Bolsos: 'Laterais' },
  },
  CAMIS1: {
    imagesByColor: { 'VERDE OCEANO': photos('camis1-oceano', 5) },
    specs: {
      Composição: '100% Lycra de alto desempenho (84% poliamida e 16% elastano)',
      'Proteção solar': 'UV50+',
      Mangas: 'Longas',
      Costura: 'Elástica, resistente a movimentos',
    },
  },
}

const normalized = value => String(value ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase()

export function withReferenceContent(product) {
  const reference = referenceContent[String(product.sku ?? '').toUpperCase()]
  if (!reference) return product
  const byColor = { ...product.imagensPorCor }
  const colors = new Map((product.opcoesEstoque ?? []).filter(option => option.color)
    .map(option => [normalized(option.color), option.color]))
  for (const [color, images] of Object.entries(reference.imagesByColor ?? {})) {
    const key = colors.get(normalized(color)) ?? color
    if (!Object.keys(byColor).some(name => normalized(name) === normalized(key) && byColor[name]?.length)) byColor[key] = images
  }
  return {
    ...product,
    ...(Object.keys(byColor).length && { imagensPorCor: byColor }),
    ...(!product.descricao && reference.description && { descricao: reference.description }),
    ...(reference.specs && { fichaTecnica: { ...reference.specs, ...product.fichaTecnica } }),
  }
}
