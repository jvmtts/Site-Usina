import type { Signature } from '../expeditions/formRoute'
export type ExpeditionMode = 'por mar' | 'serra' | 'off-road'
export interface ExpeditionDay { label: string; text: string; photos: string[] }
export interface NextEdition { dateLabel: string; spotsLabel: string; signupUrl: string }
export interface Destination {
  slug: string
  ord: string
  name: string
  titleLines: string[]
  state: string
  mode: ExpeditionMode
  description: string
  cover: string
  /** Imagem do card no índice; as artes de divulgação já trazem o nome escrito. */
  card: { src: string; hasTitle: boolean }
  coverPosition?: string
  facts: { label: string; value: string }[]
  status: 'realizada' | 'proxima'
  /** "Como foi" quando realizada; roteiro quando próxima. */
  days: ExpeditionDay[]
  /** Galeria quando realizada; carrossel quando próxima. */
  gallery: string[]
  nextEdition: NextEdition
  /** Efeito em WebGL sobre a foto da abertura. */
  effect?: 'poeira' | 'agua'
  /** Cor de destaque e cor de apoio da página; o fundo escuro é o mesmo em todas. */
  /** signature: o detalhe só daquele destino (linha do tempo, faixa entre seções, abertura). */
  theme: { accent: string; accent2: string; signature?: Signature }
  /** Formulário próprio; sem ele, o botão de inscrição abre o WhatsApp. */
  signup?: { endpoint: string }
}

/** Marca todo conteúdo que ainda depende da equipe da Usina. */
export const PROVISIONAL = 'a confirmar'

export function splitIntoDays(photos: string[], count: number): string[][] {
  const size = Math.ceil(photos.length / count)
  return Array.from({ length: count }, (_, i) => photos.slice(i * size, (i + 1) * size))
}

const signupUrl = (name: string) => 'https://wa.me/5511964467000?text=' + encodeURIComponent(
  `Olá! Tenho interesse na próxima Expedição ${name} e gostaria de receber as informações sobre data, roteiro e vagas.`,
)

const nextEdition = (name: string): NextEdition => ({
  dateLabel: `Data ${PROVISIONAL}`,
  spotsLabel: `Vagas ${PROVISIONAL}`,
  signupUrl: signupUrl(name),
})

const days = (photos: string[], count: number): ExpeditionDay[] =>
  splitIntoDays(photos, count).map((dayPhotos, i) => ({
    label: `Dia ${i + 1}`,
    text: `Texto do dia ${PROVISIONAL}`,
    photos: dayPhotos,
  }))

const angra = [2, 3, 4, 5, 6, 7, 8].map(n => `/images/Angra/FOTO%20${n}.webp`)
const capitolio = [1, 2, 3, 4, 5, 6, 7, 8].map(n => `/images/Capitolio/FOTO%20${n}.webp`)
const saoSebastiao = ['FOTO%203', 'FOTO%201', 'FOTO%202', 'FOTO%204', 'FOTO%205', 'FOTO6', 'FOTO%207', 'FOTO%208']
  .map(f => `/images/S%C3%A3o-Sebasti%C3%A3o/${f}.webp`)
const campos = [1, 2, 3, 4, 5, 6].map(n => `/images/Campos/image${n}.webp`)

export const DESTINATIONS: Destination[] = [
  {
    slug: 'angra-paraty', ord: '1ª', name: 'Angra × Paraty', titleLines: ['Angra ×', 'Paraty'],
    state: 'Rio de Janeiro', mode: 'por mar', status: 'realizada',
    description: 'Enseadas, ilhas e a travessia até as águas históricas de Paraty em uma rota acompanhada de ponta a ponta.',
    cover: angra[0], coverPosition: 'center 44%', card: { src: '/images/Angra/CAPA%20ANGRA.webp', hasTitle: true },
    facts: [{ label: 'Duração', value: '4 dias, 3 noites' }, { label: 'Grupo', value: '14 pessoas' }, { label: 'Onde', value: 'Rio de Janeiro' }],
    days: days(angra, 4), gallery: angra, nextEdition: nextEdition('Angra × Paraty'),
    theme: { accent: '#38d6cb', accent2: '#e8ac3e', signature: 'mar' }, effect: 'agua', signup: { endpoint: 'https://usebasin.com/f/2566ad740c53' },
  },
  {
    slug: 'capitolio', ord: '2ª', name: 'Capitólio', titleLines: ['Capitólio'],
    state: 'Minas Gerais', mode: 'por mar', status: 'realizada',
    description: 'Os cânions do Lago de Furnas vistos de perto, entre paredões, água verde e muitos quilômetros navegados.',
    cover: capitolio[0], coverPosition: 'center 48%', card: { src: '/images/Capitolio/capa.webp', hasTitle: true },
    facts: [{ label: 'Duração', value: '8 dias, 7 noites' }, { label: 'Grupo', value: '20 pessoas' }, { label: 'Onde', value: 'Minas Gerais' }],
    days: days(capitolio, 8), gallery: capitolio, nextEdition: nextEdition('Capitólio'),
    theme: { accent: '#86c24a', accent2: '#cf8f45', signature: 'canion' }, signup: { endpoint: 'https://usebasin.com/f/c79cfed65ef0' },
  },
  {
    slug: 'sao-sebastiao-ilhabela', ord: '3ª', name: 'São Sebastião × Ilhabela', titleLines: ['São Sebastião ×', 'Ilhabela'],
    state: 'São Paulo', mode: 'por mar', status: 'realizada',
    description: 'Do mar aberto de São Sebastião às enseadas protegidas de Ilhabela, sempre com a equipe por perto.',
    cover: saoSebastiao[0], coverPosition: 'center 58%',
    card: { src: '/images/S%C3%A3o-Sebasti%C3%A3o/SAO%20SEBAS%20X%20ILHABELA%20FOTOS%20SITE.webp', hasTitle: true },
    facts: [{ label: 'Duração', value: '4 dias, 3 noites' }, { label: 'Grupo', value: '16 pessoas' }, { label: 'Onde', value: 'São Paulo' }],
    days: days(saoSebastiao, 4), gallery: saoSebastiao, nextEdition: nextEdition('São Sebastião × Ilhabela'),
    theme: { accent: '#ff8a3d', accent2: '#4a95e6', signature: 'nautica' }, signup: { endpoint: 'https://usebasin.com/f/553ba505d7ca' },
  },
  {
    slug: 'campos-do-jordao', ord: '4ª', name: 'Campos do Jordão', titleLines: ['Campos', 'do Jordão'],
    state: 'São Paulo', mode: 'serra', status: 'realizada',
    description: 'Em agosto de 2026, a Usina foi para a Serra da Mantiqueira. Foram três dias em Campos do Jordão, com trilhas, paisagens de serra e o acompanhamento da equipe.',
    cover: campos[1], card: { src: '/images/Campos/capa.webp', hasTitle: true },
    facts: [{ label: 'Duração', value: '3 dias' }, { label: 'Onde', value: 'São Paulo' }],
    days: days(campos, 3), gallery: campos, nextEdition: nextEdition('Campos do Jordão'),
    theme: { accent: '#d8a066', accent2: '#cfdcd6', signature: 'serra' }, signup: { endpoint: 'https://usebasin.com/f/4c202af3081c' },
  },
  {
    slug: 'monte-verde', ord: '5ª', name: 'Monte Verde', titleLines: ['Monte Verde'],
    state: 'Minas Gerais', mode: 'serra', status: 'realizada',
    description: 'A Usina se reuniu em Monte Verde para três dias de trilhas e encontros na serra.',
    // shortcut: arte oficial como capa até chegarem as fotos reais da viagem.
    cover: '/images/monte-verde-capa.webp', card: { src: '/images/monte-verde-capa.webp', hasTitle: true },
    facts: [{ label: 'Duração', value: '3 dias' }, { label: 'Onde', value: 'Minas Gerais' }],
    days: days([], 3), gallery: [], nextEdition: nextEdition('Monte Verde'),
    theme: { accent: '#7dbb5f', accent2: '#9a6a40', signature: 'trilha' },
  },
  {
    slug: 'serra-negra', ord: '6ª', name: 'Serra Negra', titleLines: ['Serra Negra'],
    state: 'São Paulo', mode: 'off-road', status: 'proxima',
    description: 'A próxima expedição off-road da Usina vai para Serra Negra.',
    cover: '/images/serra-negra-capa.webp', card: { src: '/images/serra-negra-capa.webp', hasTitle: false },
    facts: [{ label: 'Tipo', value: 'Off-road' }, { label: 'Onde', value: 'São Paulo' }],
    days: [], gallery: ['/images/serra-negra-capa.webp'], nextEdition: { ...nextEdition('Serra Negra'), dateLabel: '27 e 28 de fevereiro de 2027' },
    effect: 'poeira',
    theme: { accent: '#ff7b00', accent2: '#c86b3c', signature: 'poeira' }, signup: { endpoint: 'https://usebasin.com/f/52f4bd4c726f' },
  },
]

/** Próximas expedições, na ordem em que acontecem. `status` diz só se a viagem já aconteceu. */
export const NEXT_UP: readonly string[] = ['angra-paraty', 'serra-negra']

export function getDestination(slug: string): Destination | undefined {
  return DESTINATIONS.find(d => d.slug === slug)
}

/** Página escura de um destino (ou da inscrição aberta dele): o Navbar só fica transparente nelas, não num 404. */
export function isDestinationPath(pathname: string): boolean {
  const [, section, slug, sub, ...rest] = pathname.split('/')
  const d = section === 'expedicoes' && slug ? getDestination(slug) : undefined
  if (!d || rest.length) return false
  return sub === undefined || (sub === 'inscricao' && !!d.signup)
}

/**
 * Topo do índice. `video` fica vazio até chegar o vídeo do YouTube da Usina:
 * MP4 curto, sem áudio, ~3MB. Até lá aparece só o `poster`.
 */
/** Abertura do índice: paisagens dos destinos se dissolvendo uma na outra, até ter o vídeo. */
export const INDEX_HERO: { video?: string; slides: string[] } = {
  slides: [
    '/images/Angra/FOTO%207.webp',
    '/images/Capitolio/FOTO%207.webp',
    '/images/S%C3%A3o-Sebasti%C3%A3o/FOTO%207.webp',
    '/images/Angra/FOTO%208.webp',
  ],
}
