import assert from 'node:assert/strict'
import test from 'node:test'
import { addBusinessDays, dispatchDay, dispatchMessage } from '../src/shop/dispatchCutoff.ts'

// Brasília is UTC-3, so 14:59Z is 11:59 there and 15:00Z is noon.
test('weekday orders until noon in Brasília ship the same day', () => {
  assert.match(dispatchMessage(new Date('2026-12-09T14:59:00Z')), /despachamos hoje/)
  assert.match(dispatchMessage(new Date('2026-12-09T15:00:00Z')), /amanhã/)
})

test('Friday afternoon and weekends ship on Monday', () => {
  assert.match(dispatchMessage(new Date('2026-12-11T18:00:00Z')), /segunda-feira/)
  assert.match(dispatchMessage(new Date('2026-12-12T13:00:00Z')), /segunda-feira/)
  assert.match(dispatchMessage(new Date('2026-12-14T02:00:00Z')), /amanhã/)
  assert.match(dispatchMessage(new Date('2026-12-14T12:00:00Z')), /despachamos hoje/)
})

test('national holidays count as weekends', () => {
  // Christmas 2026 is a Friday: Thursday afternoon ships on Monday.
  assert.match(dispatchMessage(new Date('2026-12-24T18:00:00Z')), /na segunda-feira/)
  assert.match(dispatchMessage(new Date('2026-12-25T13:00:00Z')), /na segunda-feira/)
  // Carnaval 2027 is Feb 8-9 and Good Friday is Mar 26 (Easter Mar 28).
  assert.match(dispatchMessage(new Date('2027-02-05T18:00:00Z')), /na quarta-feira/)
  assert.match(dispatchMessage(new Date('2027-03-26T12:00:00Z')), /na segunda-feira/)
  // Corpus Christi 2027 is Thursday May 27: Wednesday afternoon ships Friday.
  assert.match(dispatchMessage(new Date('2027-05-26T18:00:00Z')), /na sexta-feira/)
})

test('São Paulo state and city holidays count too', () => {
  // 25/1/2027 (city) is a Monday: Friday afternoon ships Tuesday. 9/7/2027 (state) is a Friday.
  assert.match(dispatchMessage(new Date('2027-01-22T18:00:00Z')), /na terça-feira/)
  assert.match(dispatchMessage(new Date('2027-07-08T18:00:00Z')), /na segunda-feira/)
})

test('dia de despacho e dias úteis contados a partir dele', () => {
  // Terça 15/12 às 10h em Brasília sai no mesmo dia; sexta 18/12 às 15h sai na segunda 21/12.
  assert.equal(new Date(dispatchDay(new Date('2026-12-15T13:00:00Z'))).toISOString().slice(0, 10), '2026-12-15')
  assert.equal(new Date(dispatchDay(new Date('2026-12-18T18:00:00Z'))).toISOString().slice(0, 10), '2026-12-21')
  // Quinta 24/12 mais 1 dia útil pula o Natal: segunda 28/12.
  assert.equal(new Date(addBusinessDays(Date.UTC(2026, 11, 24), 1)).toISOString().slice(0, 10), '2026-12-28')
})
