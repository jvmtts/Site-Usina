import { ShopError } from './validation.mjs'

const calculator = 'https://www2.correios.com.br/sistemas/precosPrazos/'
const originPostalCode = '02415972'
const dateFormat = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo' })
const services = ['PAC', 'SEDEX']
const busy = () => new ShopError(503, 'Os Correios estão indisponíveis no momento. Tente novamente.')
let form
const cache = new Map()
const pending = new Map()

async function html(path, options) {
  const response = await fetch(calculator + path, {
    ...options, redirect: 'error', signal: AbortSignal.timeout(7_000),
  })
  if (!response.ok) throw busy()
  return new TextDecoder('iso-8859-1').decode(await response.arrayBuffer())
}

function formFields(date) {
  if (form?.date === date) return form.fields
  const fields = html('default.cfm').then(page => {
    const params = new URLSearchParams()
    for (const [tag] of page.matchAll(/<input\b[^>]*>/gi)) {
      if (!/\btype\s*=\s*["']?hidden\b/i.test(tag)) continue
      const name = tag.match(/\bname\s*=\s*["']?([a-z0-9_]+)/i)?.[1]
      if (!name || !/^(dataAtual|Selecao\d*|proCod_in_\d+|nomeEmbalagem(?:Caixa|Envelope))$/i.test(name)) continue
      const value = tag.match(/\bvalue\s*=\s*["']([^"']*)["']/i)?.[1] ?? ''
      params.set(name, value)
    }
    if (!params.has('proCod_in_1')) throw busy()
    return params
  }).catch(error => {
    if (form?.fields === fields) form = undefined
    throw error
  })
  form = { date, fields }
  return fields
}

export function parseCorreios(page) {
  const rows = Array.from(page.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi), ([, row]) =>
    Array.from(row.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)<\/t[dh]>/gi), ([, cell]) =>
      cell.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim()))
  const heading = rows.find(row => row.includes('PAC') || row.includes('SEDEX'))
  const days = rows.find(row => /^Prazo de entrega\b/i.test(row[0]))
  const prices = rows.find(row => /^Valor total\b/i.test(row[0]))
  if (!heading || days?.length !== heading.length || prices?.length !== heading.length) throw busy()
  return services.flatMap(service => {
    const index = heading.indexOf(service)
    if (index < 1) return []
    const amount = prices[index].match(/^R\$\s*((?:\d+|\d{1,3}(?:\.\d{3})+),\d{2})$/)?.[1]
    const daysMatch = days[index].match(/^Dia da Postagem\s*\+\s*(\d{1,3})\s+dia(?:s)?\b/i)
    if (prices[index] === '-' && days[index] === '-') return []
    const amountCents = Number(amount?.replace(/\D/g, ''))
    const businessDays = Number(daysMatch?.[1])
    if (!Number.isSafeInteger(amountCents) || amountCents <= 0 || !Number.isInteger(businessDays)) throw busy()
    return [{ service, amountCents, businessDays }]
  })
}

async function calculate(date, postalCode, parcel) {
  const params = new URLSearchParams(await formFields(date))
  const selection = {
    data: date, cepOrigem: originPostalCode, cepDestino: postalCode, servico: '04510',
    compararServico: 'on', Formato: '1', embalagem1: 'outraEmbalagem1', embalagem2: '',
    Altura: parcel.heightCm, Largura: parcel.widthCm, Comprimento: parcel.lengthCm, Diametro: '',
    TipoEmbalagem31: '', TipoEmbalagem32: '', TipoEmbalagem33: '', TipoEmbalagem34: '',
    TipoEmbalagem8: '', TipoEmbalagem12: '', TipoEmbalagem22: '', valorDeclarado: '',
    peso: parcel.weightKg <= 0.3 ? 0.3 : Math.ceil(parcel.weightKg), Calcular: 'Calcular',
  }
  for (const [name, value] of Object.entries(selection)) params.set(name, String(value))
  return parseCorreios(await html('prazos.cfm', { method: 'POST', body: params }))
}

export async function quoteCorreios(postalCode, parcel) {
  const date = dateFormat.format()
  const key = JSON.stringify([date, postalCode, parcel])
  const cached = cache.get(key)
  if (cached?.expires > Date.now()) return cached.options
  if (pending.has(key)) return pending.get(key)
  if (pending.size >= 12) throw busy()

  const quote = calculate(date, postalCode, parcel).then(options => {
    if (cache.size >= 256) cache.delete(cache.keys().next().value)
    cache.set(key, { options, expires: Date.now() + 2 * 60_000 })
    return options
  }).finally(() => pending.delete(key))
  pending.set(key, quote)
  return quote
}
