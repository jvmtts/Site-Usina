import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import test from 'node:test'
import { catalogFeed, cleanData, handleBrowserEvent, purchaseEvent, sendPurchase } from '../server/meta.mjs'

const sha = value => createHash('sha256').update(value).digest('hex')
const env = { META_CAPI_TOKEN: 'token-de-teste' }

function fakeMeta() {
  const sent = []
  const fetcher = async (url, init) => { sent.push({ url, body: JSON.parse(init.body) }); return new Response('{}') }
  return { sent, fetcher }
}

test('feed: só produto com foto, preço e nome; link e foto absolutos; esgotado marcado', () => {
  const csv = catalogFeed([
    { id: 10, nome: 'Colete "Pro"', preco: 'R$ 199,90', descricao: 'Linha 1\nLinha 2', imagens: ['/api/catalogo-imagem?id=' + 'a'.repeat(64)], disponivel: true },
    { id: 11, nome: 'Sem foto', preco: 50, imagens: [], disponivel: true },
    { id: 12, nome: 'Sem preço', preco: null, imagens: ['https://http2.mlstatic.com/x.jpg'], disponivel: true },
    { id: 13, nome: 'Variação', preco: null, imagens: ['https://http2.mlstatic.com/y.jpg'], disponivel: true,
      opcoesEstoque: [{ id: 'a', label: 'P', price: 80, availableQuantity: 0 }, { id: 'b', label: 'M', price: 70, availableQuantity: 0 }] },
  ], 'https://www.usinadojet.com.br')
  const lines = csv.trim().split('\n')
  assert.equal(lines.length, 3)
  assert.equal(lines[1], '"10","Colete ""Pro""","Linha 1 Linha 2","in stock","new","199.90 BRL","https://www.usinadojet.com.br/catalogo/produto/10","https://www.usinadojet.com.br/api/catalogo-imagem?id=' + 'a'.repeat(64) + '","","Usina do Jet"')
  assert.match(lines[2], /^"13","Variação","Variação","out of stock","new","70.00 BRL"/)
})

test('evento do navegador: limpa os dados e não aceita Purchase nem outro site', async () => {
  assert.deepEqual(cleanData({ content_ids: ['10', '<script>'], value: '12.345', num_items: 2, currency: 'USD' }),
    { currency: 'BRL', content_ids: ['10'], content_type: 'product', value: 12.35, num_items: 2 })

  const { sent, fetcher } = fakeMeta()
  const post = (body, consent = 'usina_cookies=aceito; ') => new Request('https://www.usinadojet.com.br/api/meta-evento', {
    method: 'POST', headers: { Origin: 'https://www.usinadojet.com.br', 'User-Agent': 'teste', Cookie: consent + '_fbp=fb.1.1700000000000.123456' },
    body: JSON.stringify(body),
  })
  const page = 'https://www.usinadojet.com.br/catalogo/produto/10'
  assert.equal((await handleBrowserEvent(post({ name: 'Purchase', eventId: 'abcdefgh', url: page }), env, fetcher)).status, 400)
  assert.equal((await handleBrowserEvent(post({ name: 'ViewContent', eventId: 'abcdefgh', url: 'https://outro.site/x' }), env, fetcher)).status, 400)
  assert.equal((await handleBrowserEvent(post({ name: 'ViewContent', eventId: 'abcdefgh', url: page }, ''), env, fetcher)).status, 204)
  assert.equal((await handleBrowserEvent(post({ name: 'ViewContent', eventId: 'abcdefgh', url: page }, 'usina_cookies=recusado; '), env, fetcher)).status, 204)
  assert.equal(sent.length, 0, 'sem o Aceitar do aviso de cookies nada vai para a Meta')

  const ok = await handleBrowserEvent(post({ name: 'ViewContent', eventId: 'abcdefgh-1', url: page, data: { content_ids: ['10'], value: 199.9 } }),
    { ...env, META_TEST_EVENT_CODE: 'TEST123' }, fetcher)
  assert.equal(ok.status, 204)
  const [event] = sent[0].body.data
  assert.equal(sent[0].body.test_event_code, 'TEST123')
  assert.equal(event.event_id, 'abcdefgh-1')
  assert.equal(event.user_data.client_user_agent, 'teste')
  assert.equal(event.user_data.fbp, 'fb.1.1700000000000.123456')
})

const order = {
  id: '11111111-2222-3333-4444-555555555555', reference: 'US-ABC', total_cents: 25990, erp_error: null,
  customer_email: ' Cliente@Email.com ', customer_name: 'Ana Maria Souza',
  shipping_address: { phone: '(11) 96446-7000', city: 'São Paulo', state: 'SP', postalCode: '01310-100' },
  items: [{ productId: '10', quantity: 2, unitCents: 9995 }, { productId: '12', quantity: 1, unitCents: 6000 }],
}

test('Purchase: id do pedido, valor real, produtos do feed e dados com hash', () => {
  const event = purchaseEvent(order, { client_user_agent: 'teste', url: 'https://www.usinadojet.com.br/finalizar' })
  assert.equal(event.event_id, 'purchase-' + order.id)
  assert.equal(event.custom_data.value, 259.9)
  assert.deepEqual(event.custom_data.content_ids, ['10', '12'])
  assert.equal(event.custom_data.num_items, 3)
  assert.deepEqual(event.user_data.em, [sha('cliente@email.com')])
  assert.deepEqual(event.user_data.ph, [sha('5511964467000')])
  assert.deepEqual(event.user_data.ct, [sha('saopaulo')])
  assert.equal(event.event_source_url, 'https://www.usinadojet.com.br/finalizar')
  assert.equal(event.user_data.url, undefined)
})

test('Purchase só com pagamento real (ou código de teste) e só na primeira vez', async () => {
  const store = { read: async () => [{ client_user_agent: 'teste', url: 'https://www.usinadojet.com.br/finalizar' }] }
  const { sent, fetcher } = fakeMeta()
  await sendPurchase(order, env, fetcher, store)
  assert.equal(sent.length, 0, 'Mercado Pago em teste e sem código de teste: nada vai para a Meta')
  await sendPurchase({ ...order, erp_error: 'falhou' }, { ...env, MERCADO_PAGO_LIVE: 'true' }, fetcher, store)
  assert.equal(sent.length, 0, 'nova tentativa do Conta Azul não repete o Purchase')
  await sendPurchase(order, { ...env, MERCADO_PAGO_LIVE: 'true' }, fetcher, { read: async () => [null] })
  assert.equal(sent.length, 0, 'sem os dados do navegador a Meta recusaria o evento')
  await sendPurchase(order, { ...env, MERCADO_PAGO_LIVE: 'true' }, fetcher, store)
  assert.equal(sent.length, 1)
  assert.equal(sent[0].body.data[0].event_name, 'Purchase')
})
