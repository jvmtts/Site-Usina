const hydroIce = 'https://sailnautica.com.br/produto/colete-salva-vidas-prolife-hydro-citrus-homologado-ice/'
const hydroPurple = 'https://sailnautica.com.br/produto/colete-salva-vidas-prolife-hydro-citrus-homologado-purple/'
const hydroSandBlue = 'https://sailnautica.com.br/produto/colete-salva-vidas-prolife-hydro-citrus-homologado-sand-blue/'

const colete = (reference) => ({ weightKg: 1, lengthCm: 50, widthCm: 40, heightCm: 11, reference })
const parcels = new Map([
  ['ca-ed95618816309f6ab9721aa1', colete(hydroIce)],
  ['ca-744b4581651389d5c7e5e6a8', colete(hydroIce)],
  ['ca-3694ef51b53e77883f4c30f8', colete(hydroPurple)],
  ['ca-1ba33a9e1404d11b2b0bdb4c', colete(hydroPurple)],
  ['ca-fc61afe5168785fa8c932826', colete(hydroSandBlue)],
  ['ca-087b095aed58c8b04f49f38e', colete(hydroSandBlue)],
  ['ca-7788b16458d755d286e1e62c', {
    weightKg: 0.68, lengthCm: 27, widthCm: 12, heightCm: 12,
    reference: 'https://www.magazineluiza.com.br/oculos-100-strata-2-neon-green/p/kjhkg51h24/es/evoc/?seller_id=mxparts',
  }],
  ['ca-de14545f77f990edd38cac6c', {
    weightKg: 0.22, lengthCm: 27.7, widthCm: 15.6, heightCm: 11.3,
    reference: 'https://www.galaxus.ch/en/s3/product/100-strata-2-goggle-neon-orange-clear-lens-black-orange-neon-orange-orange-orange-black-clear-lens-s-36886615',
  }],
  ['ca-cd36aa6731c9f9f2b35908f8', {
    weightKg: 0.216, lengthCm: 20, widthCm: 10, heightCm: 9,
    reference: 'https://www.galaxus.nl/en/s3/product/100-strata-2-goggle-pink-clear-lens-pink-clear-sports-glasses-39325604',
  }],
  ['ca-9352fce0d8e6a7063ddd567e', {
    weightKg: 0.202, lengthCm: 25, widthCm: 14.6, heightCm: 10.4,
    reference: 'https://www.galaxus.de/en/s3/product/100-strata-2-junior-goggle-neon-yellow-mirror-pink-lens-black-yellow-fluo-pink-sports-glasses-60307627',
  }],
  ['ca-feaaa6cbdeae889b7a65e4d1', {
    weightKg: 0.202, lengthCm: 20.8, widthCm: 11.5, heightCm: 9.4,
    reference: 'https://www.galaxus.ch/en/s3/product/100-strata-2-junior-goggle-black-clear-lens-black-black-transparent-charcoal-transparent-sports-glas-51905812',
  }],
  ['ca-b1a5253d8578f985cfb8d7b4', {
    weightKg: 0.3, lengthCm: 25, widthCm: 15, heightCm: 12,
    reference: 'https://www.galaxus.ch/en/s3/product/100-accuri-2-goggle-blue-mirror-blue-lens-blue-blue-mirror-blue-sports-glasses-36886604',
  }],
  ['ca-1b14323357b9b812120fd02b', {
    weightKg: 0.223, lengthCm: 21.7, widthCm: 11.3, heightCm: 9.3,
    reference: 'https://www.galaxus.it/en/s3/product/100-strata-2-goggle-white-mirror-silver-lens-white-silver-sports-glasses-36886599',
  }],
  ['ca-ae34dac2f63e723dad2257a0', {
    weightKg: 0.22, lengthCm: 29.2, widthCm: 14, heightCm: 11.4,
    reference: 'https://www.galaxus.ch/en/s3/product/100-strata-2-goggle-solar-eclipse-clear-lens-blackyellow-fluo-blackyellow-fluorescent-clear-solar-ec-38704542',
  }],
  ['ca-c1f38b2449eb6fc36ad2a105', {
    weightKg: 2, lengthCm: 40, widthCm: 30, heightCm: 30,
    reference: 'https://enduro-center.pt/produto/capacete-airoh-twist-3-dirt-blk-orgflu-wht/',
  }],
  ['ca-18b23f7d00773ea30a53ed7d', {
    weightKg: 0.15, lengthCm: 21, widthCm: 11, heightCm: 9,
    reference: 'https://www.galaxus.ch/fr/s3/product/100-strata-2-goggle-white-clear-lens-lunettes-de-sport-36886598',
  }],
  ['ca-de03c72d58f7bc004d8c29ec', {
    weightKg: 0.2, lengthCm: 19.304, widthCm: 16.002, heightCm: 13.8938,
    reference: 'https://fado.vn/us/amazon/sea-doo-new-oem-linq-rxt-wake-pro-fish-pro-front-right-support-295100949-sea-doo-new-oem-linq-rxt-wake-pro-fish-pro-front-right-support-295100949-B08SWMNLNW.html',
  }],
])

const technicalSpecs = new Map([
  ['ca-4bab231735360389645692ad', {
    'Dimensões inflada': '244 × 244 × 15,25 cm', 'Carga máxima': '200 kg',
  }],
  ['ca-40ff203d016c7ff67071c09d', { 'Dimensões montado': '55,5 × 25,5 × 25,5 cm' }],
  ['ca-d66104d5212f35f00076d4d4', { 'Peso da âncora': '1,4 kg' }],
  ['ca-3a7a9ca9326e19e59e0908ef', { 'Comprimento aberto': '50 cm', 'Comprimento fechado': '26 cm' }],
  ['ca-d7c1651870856c534feecfc5', { 'Dimensões da bolsa': 'Ø 30 × 60 cm' }],
  ['ca-a5a3b0cbb1ba0c95dc3d8c85', { 'Dimensões da bolsa': 'Ø 15 × 39 cm' }],
  ['ca-c1f38b2449eb6fc36ad2a105', { 'Peso do capacete': 'A partir de 1,33 kg (± 50 g)' }],
  ['ca-86e0e31528b3f1c7d023b8e8', { 'Peso do capacete': 'A partir de 1,26 kg (± 50 g)' }],
  ['ca-543072960fa4dfca0ad262e7', { 'Peso do produto (M)': '0,75 kg', 'Dimensões do produto (M)': '56 × 46 × 9 cm' }],
  ['ca-5fa760048c248aace4ad6260', { 'Peso aproximado do capacete': '1,29 kg' }],
])

export function withShippingReferences(products) {
  return products.map(product => {
    const specs = technicalSpecs.get(String(product.id))
    const item = specs ? { ...product, fichaTecnica: { ...specs, ...product.fichaTecnica } } : product
    // Every vest ships in the same box, so one without measures in Conta Azul uses the standard vest package.
    const standard = /colete/i.test(String(product.categoria)) ? colete() : undefined
    return item.opcoesEstoque?.length
      ? { ...item, opcoesEstoque: item.opcoesEstoque.map(option => withParcel(option, standard ?? garment(product, option))) }
      : withParcel(item, standard)
  })
}

// Camisa Lycra 703L: same box as the Calção John Brava (approved by the team); weight per size from useprolife.com.
const lycraWeightKg = { P: 0.32, M: 0.35, G: 0.37, GG: 0.4, EGG: 0.5 }
function garment(product, option) {
  const weightKg = String(product.sku).toUpperCase() === 'CAMIS1' && lycraWeightKg[String(option.size ?? '').toUpperCase()]
  return weightKg ? { weightKg, lengthCm: 30, widthCm: 25, heightCm: 10 } : undefined
}

function withParcel(item, standard) {
  const embalagem = parcels.get(String(item.id)) ?? standard
  return item.embalagem || !embalagem ? item : { ...item, embalagem }
}
