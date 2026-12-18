import assert from 'node:assert/strict'
import { test } from 'node:test'
import { buildRows, groupByContact, inRange } from './rows.ts'
import type { Msg } from './types.ts'

const msg = (name: string, mine: boolean, at: string, seq = 0): Msg => ({ id: at + name + seq, name, mine, at, text: '', ts: Date.parse(at), seq })

// Noon UTC keeps every message on the same local calendar day in any timezone within ±11h.
const a = msg('Ana', false, '2024-03-01T12:00:00Z')
const b = msg('Ana', false, '2024-03-01T12:01:00Z')
const c = msg('Ana', true, '2024-03-01T12:02:00Z')
const d = msg('Ana', true, '2024-03-02T12:00:00Z')

test('buildRows inserts day separators and marks run starts and ends', () => {
  const rows = buildRows([a, b, c, d])
  assert.deepEqual(
    rows.map((r) => (r.kind === 'day' ? 'day' : `${r.first ? 'F' : '-'}${r.last ? 'L' : '-'}`)),
    ['day', 'F-', '-L', 'FL', 'day', 'FL'],
  )
})

test('groupByContact sorts by time; inRange slices half-open', () => {
  const g = groupByContact([d, b, a, c])
  const list = g.get('Ana')
  assert.ok(list)
  assert.deepEqual(list, [a, b, c, d])
  assert.deepEqual(inRange(list, b.ts, d.ts), [b, c])
  assert.equal(inRange(list, -Infinity, Infinity), list)
})

test('messages sharing a timestamp keep file order across merges', () => {
  const x = msg('Bo', false, '2024-03-01T12:00:00Z', 2)
  const y = msg('Bo', true, '2024-03-01T12:00:00Z', 1)
  const z = msg('Bo', false, '2024-03-01T11:59:59Z', 9)
  assert.deepEqual(groupByContact([x, y, z]).get('Bo'), [z, y, x])
})
