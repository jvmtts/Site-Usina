import assert from 'node:assert/strict'
import test from 'node:test'
import { existsSync } from 'node:fs'
import { ALL_DESTINATIONS, DESTINATIONS, getDestination, splitIntoDays, PROVISIONAL, NEXT_UP } from '../src/config/expeditions.ts'
import { LEGACY_REDIRECTS, expeditionPath, signupPath, REGISTRATION_TARGET } from '../src/config/routes.ts'

const onDisk = p => existsSync(new URL('../public' + decodeURI(p), import.meta.url))
// Dados de todos os destinos, inclusive os escondidos até ter o roteiro de 2027.
const any = slug => ALL_DESTINATIONS.find(d => d.slug === slug)

test('seis destinos na ordem cronológica, slugs únicos', () => {
  assert.deepEqual(ALL_DESTINATIONS.map(d => d.slug),
    ['angra-paraty', 'capitolio', 'sao-sebastiao-ilhabela', 'campos-do-jordao', 'monte-verde', 'serra-negra'])
  assert.deepEqual(ALL_DESTINATIONS.map(d => d.ord), ['1ª', '2ª', '3ª', '4ª', '5ª', '6ª'])
})

test('por enquanto só Serra Negra aparece no site', () => {
  assert.deepEqual(DESTINATIONS.map(d => d.slug), ['serra-negra'])
  assert.equal(getDestination('angra-paraty'), undefined)
})

test('só a Serra Negra é próxima e só ela tem poeira', () => {
  assert.deepEqual(ALL_DESTINATIONS.filter(d => d.status === 'proxima').map(d => d.slug), ['serra-negra'])
  assert.deepEqual(ALL_DESTINATIONS.filter(d => d.effect).map(d => [d.slug, d.effect]), [['angra-paraty', 'agua'], ['serra-negra', 'poeira']])
  assert.deepEqual(ALL_DESTINATIONS.filter(d => d.theme.signature).map(d => [d.slug, d.theme.signature]), [['angra-paraty', 'mar'], ['capitolio', 'canion'], ['sao-sebastiao-ilhabela', 'nautica'], ['campos-do-jordao', 'serra'], ['monte-verde', 'trilha'], ['serra-negra', 'poeira']])
})

test('toda imagem referenciada existe em public/', () => {
  for (const d of ALL_DESTINATIONS)
    for (const p of [d.cover, ...d.gallery, ...d.days.flatMap(x => x.photos)]) assert.ok(onDisk(p), `${d.slug}: ${p}`)
})

test('capas não são artes de divulgação com texto (exceto Monte Verde e Serra Negra, provisórias)', () => {
  assert.ok(!any('campos-do-jordao').cover.includes('Expedi'))
  assert.ok(!any('angra-paraty').cover.includes('CAPA'))
})

test('fatos reais preservados', () => {
  assert.deepEqual(any('capitolio').facts.map(f => f.value), ['8 dias, 7 noites', '20 pessoas', 'Minas Gerais'])
  assert.equal(any('angra-paraty').days.length, 4)
})

test('próxima expedição: Serra Negra, de 26 a 28 de fevereiro de 2027', () => {
  assert.deepEqual(NEXT_UP, ['serra-negra'])
  assert.equal(getDestination('serra-negra').nextEdition.dateLabel, '26 a 28 de fevereiro de 2027')
})

test('próxima edição sem dado real fica marcada como provisória', () => {
  for (const d of DESTINATIONS.filter(d => d.slug !== 'serra-negra')) assert.match(d.nextEdition.dateLabel, new RegExp(PROVISIONAL))
  assert.match(getDestination('serra-negra').nextEdition.signupUrl, /^https:\/\/wa\.me\//)
})

test('slug desconhecido', () => assert.equal(getDestination('xyz'), undefined))

test('splitIntoDays divide em blocos contíguos sem perder fotos', () => {
  assert.deepEqual(splitIntoDays(['a', 'b', 'c', 'd', 'e'], 2), [['a', 'b', 'c'], ['d', 'e']])
  assert.deepEqual(splitIntoDays(['a'], 3), [['a'], [], []])
  assert.deepEqual(splitIntoDays([], 2), [[], []])
})

test('URLs antigas apontam para as páginas novas', () => {
  // Monte Verde e Campos estão escondidas: o endereço antigo cai na lista de expedições.
  assert.equal(LEGACY_REDIRECTS['/expedicoes/monte-verde-2026'], '/expedicoes')
  assert.equal(LEGACY_REDIRECTS['/expedicoes/monte-verde-2026/inscricao'], REGISTRATION_TARGET)
  assert.equal(LEGACY_REDIRECTS['/inscricao'], REGISTRATION_TARGET)
  assert.equal(LEGACY_REDIRECTS['/expedicoes/campos-do-jordao-2026'], '/expedicoes')
  assert.equal(LEGACY_REDIRECTS['/expedicoes/campos-do-jordao-2026/inscricao'], '/expedicoes')
  assert.equal(REGISTRATION_TARGET, '/expedicoes/serra-negra/inscricao')
  assert.equal(expeditionPath('serra-negra'), '/expedicoes/serra-negra')
  assert.equal(signupPath('serra-negra'), '/expedicoes/serra-negra/inscricao')
})

import { rectInset } from '../src/expeditions/reelBand.ts'

test('rectInset recorta exatamente o card, preso à tela', () => {
  assert.equal(rectInset({ top: 200, right: 700, bottom: 500, left: 100 }, 1000, 800), 'inset(200px 300px 300px 100px)')
  assert.equal(rectInset({ top: -50, right: 1200, bottom: 300, left: -10 }, 1000, 800), 'inset(0px 0px 500px 0px)')
})

test('todo destino tem imagem de card no disco e diz se a arte já traz o título', () => {
  for (const d of ALL_DESTINATIONS) {
    assert.ok(onDisk(d.card.src), d.slug)
    assert.equal(typeof d.card.hasTitle, 'boolean')
  }
  assert.equal(any('angra-paraty').card.hasTitle, true)
  assert.equal(getDestination('serra-negra').card.hasTitle, false)
})

import { isDestinationPath } from '../src/config/expeditions.ts'
import { settleWithin } from '../src/expeditions/settleWithin.ts'

test('só páginas de destino existentes contam como hero escuro', () => {
  assert.equal(isDestinationPath('/expedicoes/serra-negra'), true)
  assert.equal(isDestinationPath('/expedicoes/capitolio'), false)
  assert.equal(isDestinationPath('/expedicoes/xyz'), false)
  assert.equal(isDestinationPath('/expedicoes'), false)
  assert.equal(isDestinationPath('/expedicoes/serra-negra/inscricao'), true)
  assert.equal(isDestinationPath('/expedicoes/monte-verde/inscricao'), false)
  assert.equal(isDestinationPath('/expedicoes/angra-paraty/inscricao'), false)
})

test('settleWithin solta no prazo mesmo se a promessa nunca termina', async () => {
  const t0 = Date.now()
  await settleWithin(new Promise(() => {}), 50)
  assert.ok(Date.now() - t0 < 500)
  await settleWithin(Promise.reject(new Error('x')), 5000)
})

import { OPEN_SIGNUPS } from '../api/protocol.js'

test('protocolo só aceita os destinos com formulário de inscrição', () => {
  assert.deepEqual(OPEN_SIGNUPS, ALL_DESTINATIONS.filter(d => d.signup).map(d => d.slug))
})

test('cada destino tem sua cor; Angra e Serra Negra têm formulário com o Basin próprio', () => {
  for (const d of ALL_DESTINATIONS) {
    assert.match(d.theme.accent, /^#[0-9a-f]{6}$/i, d.slug)
    assert.match(d.theme.accent2, /^#[0-9a-f]{6}$/i, d.slug)
  }
  assert.equal(new Set(ALL_DESTINATIONS.map(d => d.theme.accent)).size, ALL_DESTINATIONS.length)
  assert.equal(any('angra-paraty').signup.endpoint, 'https://usebasin.com/f/2566ad740c53')
  assert.equal(any('serra-negra').signup.endpoint, 'https://usebasin.com/f/ab13af1a0ece')
  assert.equal(any('serra-negra').signup.couple, true)
  assert.equal(any('capitolio').signup.endpoint, 'https://usebasin.com/f/c79cfed65ef0')
  assert.equal(any('sao-sebastiao-ilhabela').signup.endpoint, 'https://usebasin.com/f/553ba505d7ca')
  assert.equal(any('campos-do-jordao').signup.endpoint, 'https://usebasin.com/f/4c202af3081c')
  assert.equal(any('monte-verde').signup, undefined)
})

import { wakeX, tackX, gpsX } from '../src/expeditions/wake.ts'
import { routeY, routePath } from '../src/expeditions/formRoute.ts'

test('rastro da Angra passa pelo centro de cada boia e alterna o lado entre elas', () => {
  const l = { w: 400, h: 1000, cx: 200, amp: 40, stops: [200, 600] }
  for (const y of [0, 200, 600, 1000]) assert.equal(Math.round(wakeX(l, y)), 200)
  assert.equal(Math.round(wakeX(l, 100)), 240)
  assert.equal(Math.round(wakeX(l, 400)), 160)
  assert.equal(Math.round(wakeX(l, 800)), 240)
})

test('rota de veleiro em zigue-zague passa por cada ponto e bordeja no meio', () => {
  const l = { w: 400, h: 1000, cx: 200, amp: 40, stops: [200, 600] }
  for (const y of [0, 200, 600, 1000]) assert.equal(Math.round(tackX(l, y)), 200)
  assert.equal(Math.round(tackX(l, 100)), 240)
  assert.equal(Math.round(tackX(l, 50)), 220)
  assert.equal(Math.round(tackX(l, 400)), 160)
})

test('rastro de GPS treme em volta da trilha mas passa por cada ponto do dia', () => {
  const l = { w: 400, h: 1000, cx: 200, amp: 40, stops: [200, 600] }
  for (const y of [0, 200, 600, 1000]) assert.equal(Math.round(gpsX(l, y)), 200)
  const off = [50, 120, 300, 450, 800].map(y => Math.abs(gpsX(l, y) - wakeX(l, y)))
  assert.ok(off.some(d => d > 1), 'treme')
  assert.ok(off.every(d => d <= 6), 'sem sair da trilha')
})

test('rota das etapas do formulário fica dentro da faixa em todos os destinos', () => {
  for (const sig of ['mar', 'canion', 'nautica', 'serra', 'trilha', 'poeira']) {
    for (let x = 0; x <= 1000; x += 25) {
      const y = routeY(sig, x)
      assert.ok(y >= 8 && y <= 52, `${sig} em x=${x}: ${y}`)
    }
    assert.match(routePath(sig), /^M0 [\d.]+/)
  }
})
