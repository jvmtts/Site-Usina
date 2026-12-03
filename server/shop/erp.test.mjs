import assert from 'node:assert/strict'
import test from 'node:test'
import { liveStock } from './erp.mjs'

test('estoque ao vivo tenta de novo quando o Conta Azul está ocupado', async t => {
  const original = globalThis.fetch
  t.after(() => { globalThis.fetch = original })
  t.mock.method(console, 'error', () => {})
  let calls = 0
  globalThis.fetch = async () => (++calls === 1
    ? new Response('{}', { status: 429, headers: { 'retry-after': '0' } })
    : Response.json({ estoque: { quantidade_disponivel: 2 } }))
  const [line] = await liveStock([{ erpId: 'x' }], {}, async () => 'token')
  assert.equal(line.available, 2)
  assert.equal(calls, 2)

  calls = 0
  globalThis.fetch = async () => { calls++; return new Response('{}', { status: 503 }) }
  await assert.rejects(liveStock([{ erpId: 'x' }], {}, async () => 'token'), /conferir o estoque/)
  assert.equal(calls, 3)
})
