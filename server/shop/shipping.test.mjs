import assert from 'node:assert/strict'
import test from 'node:test'
import { parseCorreios } from './correios.mjs'
import { handleShipping } from './shipping.mjs'

const origin = 'http://localhost:5179'
const key = 'colete/ice'
const line = { productId: 'colete', optionId: 'ice', quantity: 1 }
const box = { weightKg: 1, lengthCm: 35, widthCm: 25, heightCm: 15 }
const env = { LOJA_FRETE_EMBALAGENS: JSON.stringify({ [key]: box }) }
const loadCatalog = async () => ({ products: [{
  id: 'colete', nome: 'Colete', disponivel: true, opcoesEstoque: [{ id: 'ice' }, { id: 'skyline' }],
}] })

function request(lines = [line], postalCode = '02378-120', requestOrigin = origin) {
  return new Request(origin + '/api/frete', {
    method: 'POST',
    headers: { origin: requestOrigin, 'content-type': 'application/json' },
    body: JSON.stringify({ postalCode, lines }),
  })
}

test('cota PAC e SEDEX e soma volumes sem duplicar a consulta', async () => {
  const calls = []
  const response = await handleShipping(request([{ ...line, quantity: 2 }]), env, async (cep, parcel) => {
    calls.push({ cep, parcel })
    return [
      { service: 'PAC', amountCents: 2580, businessDays: 5 },
      { service: 'SEDEX', amountCents: 2760, businessDays: 1 },
    ]
  }, loadCatalog)
  assert.equal(response.status, 200)
  assert.deepEqual(calls, [{ cep: '02378120', parcel: box }])
  assert.deepEqual(await response.json(), {
    postalCode: '02378120',
    volumes: 2,
    options: [
      { service: 'PAC', amountCents: 5160, businessDays: 5 },
      { service: 'SEDEX', amountCents: 5520, businessDays: 1 },
    ],
  })
})

test('recusa CEP inválido, outra origem e variação sem embalagem sem consultar os Correios', async () => {
  const unexpected = () => assert.fail('A cotação deveria ser interrompida antes da consulta.')
  assert.equal((await handleShipping(request([line], '00000'), env, unexpected)).status, 400)
  assert.equal((await handleShipping(request([line], '02378120', 'https://example.com'), env, unexpected)).status, 403)
  assert.equal((await handleShipping(request([{ ...line, optionId: 'skyline' }]), env, unexpected, loadCatalog)).status, 422)
})

test('falha do calculador não vira desconto nem frete zero', async () => {
  const response = await handleShipping(request(), env, async () => { throw new Error('Servidor indisponível') }, loadCatalog)
  assert.equal(response.status, 503)
  assert.equal('options' in await response.json(), false)
})

test('lê apenas as colunas de PAC e SEDEX no comparativo dos Correios', () => {
  const html = '<table>' +
    '<tr><td></td><td>SEDEX Hoje</td><td>SEDEX</td><td>PAC</td></tr>' +
    '<tr><th>Prazo de entrega <small>Para postagens em 30/11/2026</small></th><td>Hoje</td>' +
    '<td>Dia da Postagem + 1 dia útil</td><td>Dia da Postagem + 5 dias úteis</td></tr>' +
    '<tr><th>Valor total <br>(Sem Embalagem):</th><td>R$ 47,60</td><td>R$ 27,60</td><td>R$ 25,80</td></tr>' +
    '</table>'
  assert.deepEqual(parseCorreios(html), [
    { service: 'PAC', amountCents: 2580, businessDays: 5 },
    { service: 'SEDEX', amountCents: 2760, businessDays: 1 },
  ])
  assert.throws(() => parseCorreios('<html>Serviço temporariamente indisponível</html>'))
})

test('usa o peso bruto e as medidas da variação escolhida no catálogo', async () => {
  const large = { weightKg: 1.6, lengthCm: 50, widthCm: 40, heightCm: 15 }
  const catalog = async () => ({ products: [{
    id: 'colete', aliases: ['coleto-antigo'], nome: 'Colete', disponivel: true,
    opcoesEstoque: [{ id: 'ice', label: 'Ice P', embalagem: box }, { id: 'ice-eg', label: 'Ice EG', embalagem: large }, { id: 'ice-m', label: 'Ice M' }],
  }] })
  const calls = []
  const carrier = async (cep, parcel) => {
    calls.push({ cep, parcel })
    return [{ service: 'PAC', amountCents: 2580, businessDays: 5 }]
  }
  const response = await handleShipping(request([
    line, { productId: 'coleto-antigo', optionId: 'ice-eg', quantity: 1 },
  ]), {}, carrier, catalog)
  assert.equal(response.status, 200)
  assert.deepEqual(calls, [{ cep: '02378120', parcel: box }, { cep: '02378120', parcel: large }])
  assert.equal((await response.json()).options[0].amountCents, 5160)
  const missing = await handleShipping(request([{ ...line, optionId: 'ice-m' }]), {}, carrier, catalog)
  assert.equal(missing.status, 422)
  assert.equal(calls.length, 2)
})
