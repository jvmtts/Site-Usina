import assert from 'node:assert/strict'
import { test } from 'node:test'
import { handleShop } from './handler.mjs'

const origin = 'https://loja.example'
const subject = '558d77fe-5740-44ee-8b1e-d55152dd354e'
const config = {
  LOJA_SUPABASE_URL: 'https://example.supabase.co',
  LOJA_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_example',
}
const post = (data, headers = {}, credentials = config) => handleShop(new Request(origin + '/api/loja', {
  method: 'POST',
  headers: { Origin: origin, 'Content-Type': 'application/json', ...headers },
  body: JSON.stringify(data),
}), credentials)

test('account endpoint stays private and usable when Supabase is not configured', async () => {
  const response = await handleShop(new Request(origin + '/api/loja'), {})
  assert.equal(response.status, 200)
  assert.equal(response.headers.get('cache-control'), 'private, no-store')
  assert.deepEqual(await response.json(), {
    enabled: false, user: null, cart: [], favorites: [], addresses: [], orders: [],
  })
  assert.equal((await post({ action: 'logout' }, {}, {})).status, 503)
})

test('mutations reject missing, foreign and lookalike origins before contacting Supabase', async () => {
  for (const [headers, body] of [
    [{ 'Content-Type': 'application/json' }, '{}'],
    [{ Origin: 'https://elsewhere.example', 'Content-Type': 'application/json' }, '{}'],
    [{ Origin: origin + '.elsewhere.example', 'Content-Type': 'application/json' }, '{}'],
    [{ Origin: origin, 'Sec-Fetch-Site': 'cross-site', 'Content-Type': 'application/json' }, '{}'],
  ]) {
    const response = await handleShop(new Request(origin + '/api/loja', { method: 'POST', headers, body }), config)
    assert.equal(response.status, 403)
  }
})

test('rejects non-JSON, malformed JSON, large bodies, and out-of-bounds quantities', async () => {
  const cart = { action: 'cart', accountId: subject, line: { productId: '1', optionId: null, quantity: 100 } }
  assert.equal((await post(cart, { 'Content-Type': 'text/plain' })).status, 415)
  assert.equal((await post({ action: 'mergeCart', lines: 'a'.repeat(33_000) })).status, 413)
  assert.equal((await post(cart)).status, 400)
  const malformed = await handleShop(new Request(origin + '/api/loja', {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json' }, body: '{',
  }), config)
  assert.equal(malformed.status, 400)
})

test('only an authenticated customer may mutate cart and address data', async () => {
  const response = await post({ action: 'cart', accountId: subject, line: { productId: 'ca-fixture', optionId: null, quantity: 1 } })
  assert.equal(response.status, 401)
})

test('secure cookie sessions authorize database requests and expose only account summary', async t => {
  const email = 'fake@example.com'
  const snapshot = { name: 'Colete de teste', variant: 'Ice / G1', image: '/img/colete.webp' }
  const user = { id: subject, email, aud: 'authenticated', app_metadata: {}, user_metadata: { server_only: true } }
  const token = [
    Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url'),
    Buffer.from(JSON.stringify({ sub: subject, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url'),
    'bW9jaw',
  ].join('.')
  const received = []
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const request = new Request(input, options)
    const { pathname, search } = new URL(request.url)
    received.push({ pathname, search, authorization: request.headers.get('authorization'), body: await request.text() })
    if (pathname === '/auth/v1/token') {
      return Response.json({ access_token: token, refresh_token: 'fixture', token_type: 'bearer', expires_in: 3600, user })
    }
    if (pathname === '/auth/v1/verify') {
      return Response.json({ access_token: token, refresh_token: 'fixture', token_type: 'bearer', expires_in: 3600, user })
    }
    if (pathname === '/auth/v1/user') {
      const entry = received.at(-1)
      if (request.method === 'PUT' && JSON.parse(entry.body).password === 'Repeated password') {
        return Response.json({ code: 'same_password', message: 'Password already used' }, { status: 422 })
      }
      return Response.json(user)
    }
    if (pathname === '/auth/v1/logout') return new Response(null, { status: 204 })
    if (pathname === '/rest/v1/shop_cart' && request.method === 'GET') {
      return Response.json([{ product_id: '7', option_id: '', quantity: 2, saved_item: snapshot }])
    }
    if (pathname === '/rest/v1/rpc/shop_merge_cart') return Response.json(null)
    if (pathname === '/rest/v1/shop_orders') {
      return Response.json([{ id: 'pedido-1', reference: 'US-1', status: 'shipped', created_at: '2026-11-01T10:00:00Z', total_cents: 13990, tracking_code: null }])
    }
    return Response.json([])
  })
  const fixtures = config
  const login = await post({ action: 'login', email, password: 'Senha segura!' }, {}, fixtures)
  assert.equal(login.status, 200)
  assert.deepEqual(await login.json(), { ok: true })
  const sessionCookies = login.headers.getSetCookie()
  assert.ok(sessionCookies.length)
  for (const cookie of sessionCookies) {
    assert.match(cookie, /^__Host-loja-session/)
    assert.match(cookie, /HttpOnly/i)
    assert.match(cookie, /Secure/i)
    assert.match(cookie, /SameSite=Lax/i)
    assert.doesNotMatch(cookie, /Domain=/i)
  }
  const Cookie = sessionCookies.map(cookie => cookie.split(';')[0]).join('; ')
  const response = await handleShop(new Request(origin + '/api/loja', { headers: { Cookie } }), fixtures)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), {
    enabled: true, cpf: null, phone: null, user: { id: subject, email }, cart: [{ productId: '7', optionId: null, quantity: 2, snapshot }],
    favorites: [], couponCode: null, addresses: [], orders: [
      { id: 'pedido-1', reference: 'US-1', status: 'shipped', createdAt: '2026-11-01T10:00:00Z', total: 13990, trackingCode: null, approvedAt: null, couponCode: null, discount: 0 },
    ],
  })

  const stale = await post({
    action: 'cart', accountId: 'fe77928f-7e68-45a8-b10b-53bf80ec56d7',
    line: { productId: '7', optionId: null, quantity: 0 },
  }, { Cookie }, fixtures)
  assert.equal(stale.status, 409)

  const merged = await post({ action: 'mergeCart', accountId: subject, lines: [
    { productId: '7', optionId: null, quantity: 3, price: 1, snapshot },
    { productId: '8', optionId: 'ca-variant', quantity: 5, snapshot: { name: 'Boné', image: 'https://example.com/tracker.png' } },
  ] }, { Cookie }, fixtures)
  assert.equal(merged.status, 200)
  const dbCalls = received.filter(call => call.pathname.startsWith('/rest/v1/'))
  assert.equal(dbCalls.length, 6)
  assert.ok(dbCalls.every(call => call.authorization === 'Bearer ' + token))
  assert.deepEqual(JSON.parse(dbCalls.find(call => call.pathname.endsWith('shop_merge_cart')).body), {
    lines: [
      { product_id: '7', option_id: '', quantity: 3, saved_item: snapshot },
      { product_id: '8', option_id: 'ca-variant', quantity: 5, saved_item: { name: 'Boné' } },
    ],
  })

  const password = 'Senha recuperada!'
  const tokenHash = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
  assert.equal((await post({ action: 'reset', password }, { Cookie }, fixtures)).status, 400)
  assert.equal((await post({ action: 'confirm', type: 'recovery', tokenHash }, {}, fixtures)).status, 400)
  assert.equal(received.filter(call => call.pathname === '/auth/v1/verify').length, 0)

  const successfulReset = await post({ action: 'reset', tokenHash, password }, {}, fixtures)
  assert.equal(successfulReset.status, 200)
  assert.match(successfulReset.headers.getSetCookie()[0], /HttpOnly/i)
  const otp = received.find(call => call.pathname === '/auth/v1/verify')
  const { type, token_hash } = JSON.parse(otp.body)
  assert.equal(type, 'recovery')
  assert.equal(token_hash, tokenHash)
  const change = received.find(call => call.pathname === '/auth/v1/user' && call.body)
  assert.equal(change.authorization, 'Bearer ' + token)
  assert.equal(JSON.parse(change.body).password, password)

  const failedReset = await post({ action: 'reset', tokenHash, password: 'Repeated password' }, {}, fixtures)
  assert.equal(failedReset.status, 400)
  assert.deepEqual(failedReset.headers.getSetCookie(), [])
  assert.equal(received.at(-1).pathname, '/auth/v1/logout')
  assert.equal(received.at(-1).search, '?scope=local')
})


test('Google OAuth exchanges the code with the verifier from the initiating browser', async t => {
  const credentials = { ...config, LOJA_GOOGLE_LOGIN: 'true' }
  const callback = origin + '/api/loja'
  const user = { id: subject, email: 'oauth@example.com', app_metadata: {}, user_metadata: {} }
  let exchanged = 0
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    assert.equal(String(input), config.LOJA_SUPABASE_URL + '/auth/v1/token?grant_type=pkce')
    const { auth_code, code_verifier } = JSON.parse(init.body)
    assert.equal(auth_code, 'example-oauth-code')
    assert.ok(code_verifier.length >= 43)
    exchanged++
    return Response.json({ access_token: 'fixture', refresh_token: 'fixture', token_type: 'bearer', expires_in: 3600, user })
  })

  assert.equal((await post({ action: 'google' })).status, 403)
  const start = await post({ action: 'google', destination: '/carrinho?etapa=revisao' }, {}, credentials)
  assert.equal(start.status, 200)
  const authorization = new URL((await start.json()).redirectTo)
  assert.equal(authorization.searchParams.get('provider'), 'google')
  assert.equal(authorization.searchParams.get('redirect_to'), callback)
  assert.equal(authorization.searchParams.get('code_challenge_method'), 's256')
  const cookies = start.headers.getSetCookie()
  assert.ok(cookies.some(value => /^__Host-loja-session-flow-/.test(value)))
  assert.ok(cookies.every(value => /HttpOnly/i.test(value) && /Secure/i.test(value)))

  const unaffiliated = await handleShop(new Request(callback + '?code=example-oauth-code'), credentials)
  assert.equal(exchanged, 0)
  assert.match(unaffiliated.headers.get('location'), /^https:\/\/loja\.example\/conta\/entrar\?google=erro/)
  const request = new Request(callback + '?code=example-oauth-code', {
    headers: { cookie: cookies.map(value => value.split(';', 1)[0]).join('; ') },
  })
  const finished = await handleShop(request, credentials)
  assert.equal(exchanged, 1)
  assert.equal(finished.status, 303)
  assert.equal(finished.headers.get('location'), origin + '/carrinho?etapa=revisao')
  assert.ok(finished.headers.getSetCookie().some(value => /^__Host-loja-session=/.test(value)))
  assert.ok(finished.headers.getSetCookie().some(value => /^__Host-loja-google-return=.*Max-Age=0/.test(value)))
})

test('only the configured tester can save a simulated order with server-confirmed values', async t => {
  const email = 'tester@example.test'
  const user = { id: subject, email, email_confirmed_at: '2026-12-01T10:00:00Z', aud: 'authenticated' }
  const orderId = '3b571033-3c48-431d-8456-94af2b0948b2'
  const addressId = '781b56d2-c6a8-450b-8615-7de23f2cfe6c'
  const reference = 'TESTE-' + orderId.toUpperCase()
  const secret = 'v'.repeat(43)
  const env = { ...config, LOJA_PEDIDO_TESTE_EMAIL: email, LOJA_PEDIDO_TESTE_TOKEN: secret }
  const token = [
    Buffer.from('{}').toString('base64url'),
    Buffer.from(JSON.stringify({ sub: subject, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url'),
    'fixture',
  ].join('.')
  const parcel = { weightKg: 0.6, lengthCm: 25, widthCm: 20, heightCm: 10 }
  const catalog = async () => ({ products: [
    { id: '7', nome: 'Colete', preco: 90, disponivel: true, availableQuantity: 2, embalagem: parcel },
    { id: '8', nome: 'Boné', preco: 40, disponivel: true, availableQuantity: 1, embalagem: parcel },
    { id: '10', nome: 'Luva', preco: 55, disponivel: true, availableQuantity: 5, embalagem: parcel },
  ] })
  const quote = async cep => {
    assert.equal(cep, '02378120')
    return [{ service: 'SEDEX', amountCents: 1100, businessDays: 1 }]
  }
  const writes = []
  let saved = false
  const address = {
    recipient: 'Ana Souza', postal_code: '02378120', street: 'Rua Guapeu', number: '39', complement: '',
    district: 'Jardim', city: 'São Paulo', state: 'SP',
  }
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const request = new Request(input, init)
    const { pathname, searchParams } = new URL(request.url)
    if (pathname === '/auth/v1/token') {
      return Response.json({ access_token: token, refresh_token: 'fixture', token_type: 'bearer', expires_in: 3600, user })
    }
    if (pathname === '/auth/v1/user') return Response.json(user)
    // Product 9 sold out after it was added: it stays in the cart but must not enter the order.
    if (pathname === '/rest/v1/shop_cart') return Response.json([
      { product_id: '7', option_id: '', quantity: 2 },
      { product_id: '8', option_id: '', quantity: 2 },
      { product_id: '9', option_id: '', quantity: 1 },
      // In stock but not sent: a "Comprar agora" checkout of product 7 leaves it in the cart, out of the order.
      { product_id: '10', option_id: '', quantity: 1 },
    ])
    if (pathname === '/rest/v1/shop_addresses' && searchParams.has('id')) {
      return Response.json(searchParams.get('id') === 'eq.' + addressId ? [address] : [])
    }
    if (pathname === '/rest/v1/shop_orders' && searchParams.has('id')) return Response.json(saved ? [{ reference }] : [])
    if (pathname === '/rest/v1/rpc/shop_save_test_order') {
      writes.push(await request.json())
      saved = true
      return Response.json(reference)
    }
    return Response.json([])
  })
  const login = await post({ action: 'login', email, password: 'Senha segura!' })
  const Cookie = login.headers.getSetCookie().map(cookie => cookie.split(';')[0]).join('; ')
  const account = await handleShop(new Request(origin + '/api/loja', { headers: { Cookie } }), env)
  assert.equal((await account.json()).canSimulatePayment, undefined)
  const payload = {
    action: 'simulatePayment', accountId: subject, addressId, orderId, service: 'SEDEX',
    subtotal: 18000, freight: 1100, discount: 0, couponCode: null, postalCode: '02378120', cpf: '529.982.247-25', phone: '(11) 96446-7000',
    lines: [{ productId: '7', optionId: null, quantity: 2 }],
  }
  const submit = (data = payload, settings = env, headers = { Cookie }) => handleShop(new Request(origin + '/api/loja', {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(data),
  }), settings, catalog, quote)

  assert.equal((await submit(payload, config)).status, 403)
  assert.equal((await submit(payload, env, {})).status, 401)
  assert.equal((await submit(payload, { ...env, MERCADO_PAGO_LIVE: 'true' })).status, 403)
  assert.equal((await submit({ ...payload, phone: '123' })).status, 400)
  assert.equal((await submit(payload, { ...env, LOJA_PEDIDO_TESTE_EMAIL: 'another@example.test' })).status, 403)
  assert.equal((await submit({ ...payload, freight: 1 })).status, 409)
  assert.equal((await submit({ ...payload, subtotal: 1 })).status, 409)
  assert.equal((await submit({ ...payload, lines: [{ productId: '7', optionId: null, quantity: 1 }] })).status, 409)
  assert.equal((await submit({ ...payload, addressId: orderId })).status, 409)
  assert.equal((await submit({ ...payload, lines: [...payload.lines, { productId: '9', optionId: null, quantity: 1 }] })).status, 409)
  assert.equal((await submit({ ...payload, cpf: '529.982.247-26' })).status, 400)
  assert.equal(writes.length, 0)

  const response = await submit()
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { ok: true, reference })
  assert.deepEqual(writes, [{
    p_order: orderId, p_total: 19100, p_token: secret,
    p_details: {
      customerName: 'Ana Souza', customerEmail: email, customerCpf: '52998224725', shippingService: 'SEDEX', freightCents: 1100,
      couponCode: null, discountCents: 0, freightDiscountCents: 0,
      shippingAddress: {
        recipient: 'Ana Souza', postalCode: '02378120', street: 'Rua Guapeu', number: '39', complement: '',
        district: 'Jardim', city: 'São Paulo', state: 'SP', phone: '11964467000',
      },
      items: [{ productId: '7', optionId: null, name: 'Colete', option: null, sku: null, quantity: 2, unitCents: 9000, discountCents: 0 }],
    },
  }])
  assert.deepEqual(await (await submit()).json(), { ok: true, reference })
  assert.equal(writes.length, 1)
})

test('cupom sem login responde "Entre na sua conta para usar um cupom."', async () => {
  const response = await post({ action: 'coupon', accountId: subject, code: 'DEZ', cpf: null, lines: [{ productId: '7', optionId: null, quantity: 1 }], postalCode: null, service: null })
  assert.equal(response.status, 401)
  assert.deepEqual(await response.json(), { error: 'Entre na sua conta para usar um cupom.' })
})

test('prévia do cupom calcula o desconto com os preços do servidor e guarda o código com o carrinho', async t => {
  const user = { id: subject, email: 'cliente@example.test', aud: 'authenticated' }
  const token = [
    Buffer.from('{}').toString('base64url'),
    Buffer.from(JSON.stringify({ sub: subject, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url'),
    'fixture',
  ].join('.')
  const parcel = { weightKg: 0.6, lengthCm: 25, widthCm: 20, heightCm: 10 }
  const catalog = async () => ({ products: [
    { id: '7', nome: 'Colete', preco: 90, disponivel: true, availableQuantity: 2, embalagem: parcel },
    { id: '8', nome: 'Boné', preco: 40, disponivel: true, availableQuantity: 1, embalagem: parcel },
  ] })
  const quote = async () => [{ service: 'PAC', amountCents: 2500, businessDays: 5 }]
  let coupon = { code: 'COLETE', kind: 'products', valueType: 'percent', value: 50, productIds: ['7'], productNames: ['Colete'], includesShipping: true }
  const writes = []
  const lookups = []
  t.mock.method(globalThis, 'fetch', async (input, init) => {
    const request = new Request(input, init)
    const { pathname } = new URL(request.url)
    if (pathname === '/auth/v1/token') return Response.json({ access_token: token, refresh_token: 'fixture', token_type: 'bearer', expires_in: 3600, user })
    if (pathname === '/auth/v1/user') return Response.json(user)
    if (pathname === '/rest/v1/rpc/shop_find_coupon') {
      lookups.push(await request.json())
      return Response.json(coupon)
    }
    if (pathname === '/rest/v1/shop_cart_coupon') {
      writes.push({ method: request.method, body: request.method === 'POST' ? await request.json() : null })
      return new Response(null, { status: 201 })
    }
    return Response.json([])
  })
  const login = await post({ action: 'login', email: user.email, password: 'Senha segura!' })
  const Cookie = login.headers.getSetCookie().map(cookie => cookie.split(';')[0]).join('; ')
  const preview = data => handleShop(new Request(origin + '/api/loja', {
    method: 'POST', headers: { Origin: origin, 'Content-Type': 'application/json', Cookie },
    body: JSON.stringify({ action: 'coupon', accountId: subject, cpf: '529.982.247-25', postalCode: '02378120', service: 'PAC', ...data }),
  }), config, catalog, quote)
  const lines = [{ productId: '7', optionId: null, quantity: 2 }, { productId: '8', optionId: null, quantity: 1 }]

  const applied = await preview({ code: ' colete ', lines })
  assert.equal(applied.status, 200)
  assert.deepEqual(await applied.json(), {
    code: 'COLETE', discountCents: 7000, productsDiscountCents: 4500, freightDiscountCents: 2500, lineDiscounts: { '7/': 4500 },
  })
  assert.deepEqual(lookups[0], { p_code: 'COLETE', p_cpf: '52998224725' })
  assert.equal(writes[0].method, 'POST')
  assert.equal(writes[0].body.code, 'COLETE')
  assert.equal(writes[0].body.user_id, subject)

  const noShipping = await preview({ code: 'COLETE', lines, postalCode: null, service: null })
  assert.equal((await noShipping.json()).freightDiscountCents, 0)

  const refused = await preview({ code: 'COLETE', lines: [lines[1]] })
  assert.equal(refused.status, 422)
  assert.deepEqual(await refused.json(), { error: 'Este cupom vale para: Colete.' })

  coupon = null
  const unknown = await preview({ code: 'NADA', lines })
  assert.equal(unknown.status, 422)
  assert.deepEqual(await unknown.json(), { error: 'Cupom não encontrado.' })

  writes.length = 0
  const removed = await preview({ code: null, lines })
  assert.deepEqual(await removed.json(), { code: null })
  assert.deepEqual(writes, [{ method: 'DELETE', body: null }])
})

test('reenviar o e-mail de confirmação chama o resend do Supabase', async t => {
  const received = []
  t.mock.method(globalThis, 'fetch', async (input, options) => {
    const request = new Request(input, options)
    received.push({ pathname: new URL(request.url).pathname, body: await request.text() })
    return Response.json({})
  })
  const response = await post({ action: 'resend', email: 'cliente@exemplo.com' })
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { ok: true })
  const call = received.find(entry => entry.pathname === '/auth/v1/resend')
  assert.ok(call)
  assert.equal(JSON.parse(call.body).type, 'signup')
  assert.equal(JSON.parse(call.body).email, 'cliente@exemplo.com')
  assert.equal((await post({ action: 'resend', email: 'nao-e-email' })).status, 400)
})
