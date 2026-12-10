import { catalogService } from '../catalog/service.mjs'
import { catalogSettings, storage } from '../catalog/settings.mjs'
import { produtos } from '../../src/data/produtos-base.mjs'
import { waitUntil } from '@vercel/functions'
import { ShopError } from './validation.mjs'

const api = 'https://api-v2.contaazul.com'
const stockUnavailable = () => new ShopError(503, 'Não foi possível conferir o estoque agora. Tente novamente.')

const pause = ms => new Promise(resolve => setTimeout(resolve, ms))

export async function contaAzulToken(env = process.env) {
  return catalogService(storage(env), catalogSettings(env), produtos).accessToken()
}

// After a sale the public catalog must drop what was sold without waiting for the 15-minute schedule.
// A sync already running may have read the stock before the sale, so keep trying until one starts after it.
export function refreshCatalogAfterSale(env = process.env) {
  waitUntil((async () => {
    const service = catalogService(storage(env), catalogSettings(env), produtos)
    for (let attempt = 0; attempt < 10; attempt++) {
      const result = await service.synchronize()
      if (result !== null) {
        if (result !== 'updated') console.error('Catálogo não atualizado após a venda', { result })
        return
      }
      await pause(20_000)
    }
    console.error('Catálogo não atualizado após a venda: coleta ocupada')
  })().catch(error => console.error('Catálogo não atualizado após a venda', String(error))))
}

async function request(token, method, path, body) {
  let response
  // The scheduled catalog sync can hit Conta Azul's rate limit; a busy answer is retried.
  // Writes are retried only on 429, which means the request was not processed (no duplicate sale).
  for (let attempt = 1; ; attempt++) {
    try {
      response = await fetch(api + path, {
        method,
        headers: { Accept: 'application/json', Authorization: 'Bearer ' + token, ...(body && { 'Content-Type': 'application/json' }) },
        body: body && JSON.stringify(body),
        redirect: 'error',
        signal: AbortSignal.timeout(12_000),
      })
    } catch {
      if (method === 'GET' && attempt < 3) {
        await pause(800 * attempt)
        continue
      }
      throw new Error('O Conta Azul não respondeu (' + method + ' ' + path.split('?')[0] + ').')
    }
    const busy = response.status === 429 || (method === 'GET' && response.status >= 500)
    if (!busy || attempt >= 3) break
    const wait = Math.min(3, Number(response.headers.get('retry-after')) || attempt)
    await pause(wait * 1000)
  }
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error('O Conta Azul recusou ' + method + ' ' + path.split('?')[0] + ' (HTTP ' + response.status + '): ' +
      JSON.stringify(data).slice(0, 300))
  }
  return data
}

// Live balance straight from the ERP, so a sale made on another channel minutes ago is already counted.
export async function liveStock(lines, env, tokenFor = contaAzulToken) {
  const token = await tokenFor(env).catch(error => {
    console.error('Estoque ao vivo: sem acesso ao Conta Azul', String(error))
    return null
  })
  if (!token) {
    console.error('Estoque ao vivo: Conta Azul sem token')
    throw stockUnavailable()
  }
  try {
    return await Promise.all(lines.map(async line => {
      const product = await request(token, 'GET', '/v1/produtos/' + line.erpId)
      const available = product?.estoque?.quantidade_disponivel
      if (!Number.isFinite(available)) throw new Error('Saldo ausente')
      return { ...line, available: Math.floor(available) }
    }))
  } catch (error) {
    console.error('Estoque ao vivo falhou', String(error))
    throw stockUnavailable()
  }
}

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date())
const formatCpf = cpf => cpf.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4')

async function customerId(token, order) {
  const found = await request(token, 'GET', '/v1/pessoas?' + new URLSearchParams({ documentos: order.customer_cpf, tamanho_pagina: '10' }))
  const existing = found?.items?.find(person => String(person.documento ?? '').replace(/\D/g, '') === order.customer_cpf)
  if (existing?.id) return existing.id
  const address = order.shipping_address
  const created = await request(token, 'POST', '/v1/pessoas', {
    nome: order.customer_name,
    tipo_pessoa: 'Física',
    cpf: formatCpf(order.customer_cpf),
    email: order.customer_email ?? undefined,
    perfis: [{ tipo_perfil: 'Cliente' }],
    enderecos: address ? [{
      logradouro: address.street, numero: address.number, complemento: address.complement || undefined,
      bairro: address.district, cidade: address.city, estado: address.state,
      cep: address.postalCode.replace(/^(\d{5})(\d{3})$/, '$1-$2'), pais: 'Brasil',
    }] : undefined,
  })
  if (!created?.id) throw new Error('O Conta Azul não devolveu o id do cliente.')
  return created.id
}

// Registers a paid site order as an approved sale in the ERP, with the customer the buyer filled in.
const siteSeller = 'site da usina'
const plainName = text => String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase()

// Sales from the site carry the seller "Site da Usina" (registered by the team in Conta Azul), so they stand out
// in the sales list. Conta Azul has no origin field on create; a missing seller never blocks the sale.
async function siteSellerId(token) {
  try {
    const sellers = await request(token, 'GET', '/v1/venda/vendedores')
    const list = Array.isArray(sellers) ? sellers : sellers?.itens ?? sellers?.items ?? []
    return list.find(seller => plainName(seller.nome) === siteSeller)?.id
  } catch (error) {
    console.warn('Vendedor "Site da Usina" não consultado', String(error))
    return undefined
  }
}

export async function registerSale(order, env, tokenFor = contaAzulToken) {
  const token = await tokenFor(env)
  if (!token) throw new Error('Conta Azul desconectado.')
  const items = order.items ?? []
  if (!items.length || items.some(item => !item.erpId)) throw new Error('Pedido sem vínculo com produtos do Conta Azul.')
  const clientId = await customerId(token, order)
  const sellerId = await siteSellerId(token)
  const next = await request(token, 'GET', '/v1/venda/proximo-numero')
  const numero = Number(next?.numero ?? next?.proximo_numero ?? next)
  if (!Number.isSafeInteger(numero)) throw new Error('O Conta Azul não devolveu o próximo número de venda.')
  const date = today()
  const total = order.total_cents / 100
  const free = order.payment_method === 'cupom'
  const pix = order.payment_method === 'pix'
  // API docs (createvenda): composicao_de_valor accepts desconto {tipo: 'VALOR', valor} in reais, up to items + freight.
  const discount = (items.reduce((sum, item) => sum + (item.discountCents ?? 0), 0) + (order.freight_discount_cents ?? 0)) / 100
  const sale = await request(token, 'POST', '/v1/venda', {
    id_cliente: clientId,
    numero,
    situacao: 'APROVADO',
    data_venda: date,
    id_vendedor: sellerId,
    itens: items.map(item => ({
      id: item.erpId, quantidade: item.quantity, valor: item.unitCents / 100,
      descricao: (item.option ? item.name + ' - ' + item.option : item.name) + (item.sku ? ' (SKU ' + item.sku + ')' : ''),
    })),
    composicao_de_valor: {
      frete: (order.freight_cents ?? 0) / 100,
      ...(discount > 0 && { desconto: { tipo: 'VALOR', valor: discount } }),
    },
    condicao_pagamento: {
      opcao_condicao_pagamento: 'À vista',
      tipo_pagamento: free ? 'OUTRO' : pix ? 'PIX_PAGAMENTO_INSTANTANEO' : 'CARTAO_CREDITO',
      parcelas: [{ data_vencimento: date, valor: total, descricao: free ? 'Cupom' : 'Mercado Pago ' + (order.payment_id ?? '') }],
    },
    observacoes: 'Pedido do Site da Usina ' + order.reference + (free ? '' : ' · Mercado Pago ' + (order.payment_id ?? '')) +
      (order.coupon_code ? ' · Cupom ' + order.coupon_code : '') + ' · Envio ' + (order.shipping_service ?? ''),
  })
  if (!sale?.id) throw new Error('O Conta Azul não devolveu o id da venda.')
  return { id: sale.id, numero: sale.numero ?? numero }
}
