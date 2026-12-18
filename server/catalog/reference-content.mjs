// Photos and texts taken from the brand or marketplace pages the team pointed to, by Conta Azul SKU.
// They only fill gaps: anything Conta Azul already sends (photos, description, a spec) is kept as is.
// Sources: johnnbrava.com.br (calção), useprolife.com/products/camisa-lycra-703l (camisa), Mercado Livre (coletes).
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
  // Mercado Livre listings MLBU3936294072 (Rally dos Mares) and MLBU4153849432 (Skyline).
  COLET3: {
    imagesByColor: {
      'Rally Bússola': photos('colet3-rally-bussola', 3),
      'Rally Fitas': photos('colet3-rally-fitas', 1),
      Skyline: photos('colet3-skyline', 8),
    },
    specs: {
      'Homologação Marinha': '211.001/2020',
      Impermeável: 'Sim',
      Enchimento: 'Camadas de polietileno',
      Flutuabilidade: 'De acordo com o tamanho',
    },
  },
  CAMIS1: {
    // VERDE COM PRETO is not on the brand page; the team's own photo of it stays its gallery.
    imagesByColor: { 'VERDE OCEANO': photos('camis1-oceano', 5), 'VERDE COM PRETO': ['/images/produtos/conta-azul/camis1-2.webp'] },
    specs: {
      Composição: '100% Lycra de alto desempenho (84% poliamida e 16% elastano)',
      'Proteção solar': 'UV50+',
      Mangas: 'Longas',
      Costura: 'Elástica, resistente a movimentos',
    },
  },
}

// Keyed by name: the grouped Accuri 2 takes the SKU of whichever Conta Azul item leads the group.
// Photos: 100percent.com.br (Neon Yellow, Glow, Roy), mxparts.com.br (Superdome), gringamx.com (Blue).
const accuriYellow = photos('oculos-accuri2-neon-yellow', 1)
referenceContent['Óculos 100% Accuri 2'] = {
  imagesByColor: {
    'Neon Yellow Fluo Yellow Am Fluor': accuriYellow,
    'Neon Yellow': accuriYellow,
    Glow: photos('oculos-accuri2-glow', 3),
    Superdome: photos('oculos-accuri2-superdome', 3),
    Roy: photos('oculos-accuri2-roy', 3),
    'Blue Reflex Blue Azul': photos('oculos-accuri2-blue', 2),
  },
  // The team asked to take these two off the site; they stay in Conta Azul.
  hiddenColors: ['Spray', 'Vaulter'],
}
// Same color photos for the Watercraft model, now listed apart; the team asked to show its Spray and Vaulter.
referenceContent['Óculos 100% Accuri 2 Watercraft'] = { imagesByColor: referenceContent['Óculos 100% Accuri 2'].imagesByColor }

referenceContent['Óculos 100% Strata 2'] = {
  imagesByColor: {
    'Espelhado Solar Eclipse': photos('oculos-strata2-solar-mirror', 1),
    Blue: photos('oculos-strata2-blue', 3),
    'Neon Orange': photos('oculos-strata2-orange', 3),
    Pink: photos('oculos-strata2-pink', 1),
    White: photos('oculos-strata2-white-clear', 6),
    'Solar Eclipse': photos('oculos-strata2-solar-clear', 1),
    'Espelhado White': photos('oculos-strata2-white-mirror', 1),
    Grey: photos('oculos-strata2-grey', 1),
    'Neon Green': photos('oculos-strata2-green', 1),
    'Amarelo Neon': photos('oculos-strata2-yellow', 1),
    Maupiti: photos('oculos-strata2-maupiti', 1),
  },
}

referenceContent['Óculos 100% Strata 2 Juvenil'] = {
  imagesByColor: {
    'Esp. Neon Yellow Neon Yellow Am Fluor': photos('oculos-strata2-juvenil-neon-yellow-espelhado', 1),
    Black: photos('oculos-strata2-juvenil-black', 1),
  },
  specs: {
    Ajuste: 'Juvenil',
    Lente: 'Policarbonato com tratamento antiembaçante',
    Espuma: 'Duas camadas',
    Tira: '40 mm, com revestimento de silicone',
    'Encaixe da lente': '9 pontos',
    'Lente Neon Yellow': 'Espelhada rosa',
    'Lente Black': 'Transparente',
  },
}

// Photos from the Mercado Livre listings MLB5395483024 (2 m), MLB5467016801 (3 m) and MLB4445402395 (5 m).
// Left out: photos stating another length, marketplace ads, and 5 m photos repeated from the 2 m listing.
referenceContent['Kit Cabo Rebocador / Atracador'] = {
  imagesByOption: {
    '2 Metros': photos('kit-cabo-2m', 8),
    '3 Metros': photos('kit-cabo-3m', 2),
    '5 Metros': photos('kit-cabo-5m', 6),
  },
}

const normalized = value => String(value ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase()

export function withReferenceContent(product) {
  const reference = referenceContent[String(product.sku ?? '').toUpperCase()] ?? referenceContent[product.nome]
  if (!reference) return product
  const hidden = new Set((reference.hiddenColors ?? []).map(normalized))
  if (hidden.size) {
    const options = (product.opcoesEstoque ?? []).filter(option => !hidden.has(normalized(option.color)))
    const priced = options.filter(option => option.price !== null)
    product = {
      ...product, opcoesEstoque: options,
      ...(priced.length && { preco: Math.min(...priced.map(option => option.price)) }),
      imagensPorCor: Object.fromEntries(Object.entries(product.imagensPorCor ?? {})
        .filter(([color]) => !hidden.has(normalized(color)))),
    }
  }
  if (reference.imagesByOption) {
    const byOption = new Map(Object.entries(reference.imagesByOption).map(([label, images]) => [normalized(label), images]))
    const options = (product.opcoesEstoque ?? []).map(option => option.images?.length || !byOption.has(normalized(option.label))
      ? option : { ...option, images: byOption.get(normalized(option.label)) })
    product = { ...product, opcoesEstoque: options,
      imagens: product.imagens?.length ? product.imagens : options.find(option => option.images?.length)?.images ?? [] }
  }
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
