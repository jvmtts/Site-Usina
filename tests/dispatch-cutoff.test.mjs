import assert from 'node:assert/strict'
import test from 'node:test'
import { dispatchMessage } from '../src/shop/dispatchCutoff.ts'

// Brasília is UTC-3, so 14:59Z is 11:59 there and 15:00Z is noon.
test('weekday orders until noon in Brasília ship the same day', () => {
  assert.match(dispatchMessage(new Date('2026-12-09T14:59:00Z')), /despachamos hoje/)
  assert.match(dispatchMessage(new Date('2026-12-09T15:00:00Z')), /amanhã/)
})

test('Friday afternoon and weekends ship on Monday', () => {
  assert.match(dispatchMessage(new Date('2026-12-11T18:00:00Z')), /segunda-feira/)
  assert.match(dispatchMessage(new Date('2026-12-12T13:00:00Z')), /segunda-feira/)
  assert.match(dispatchMessage(new Date('2026-12-14T02:00:00Z')), /segunda-feira/)
  assert.match(dispatchMessage(new Date('2026-12-14T12:00:00Z')), /despachamos hoje/)
})
