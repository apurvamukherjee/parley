import assert from 'node:assert/strict'
import { test } from 'node:test'
import { search } from './search.ts'
import type { Msg } from './types.ts'

const m = (id: string, name: string, text: string, ts: number): Msg => ({ id, name, mine: false, at: '', text, ts, seq: 0 })

test('search matches edited text, contact names, newest first', () => {
  const contacts = [
    { name: 'Ana', msgs: [m('1', 'Ana', 'Pizza tonight?', 1), m('2', 'Ana', 'pizza again', 2), m('3', 'Ana', 'old', 3)] },
    { name: 'Pizza Place', msgs: [m('4', 'Pizza Place', 'order ready', 4)] },
    { name: 'Bo', msgs: [m('5', 'Bo', 'nothing', 5)] },
  ]
  const { hits, total } = search(contacts, 'PIZZA', new Map([['3', 'more pizza']]))
  assert.equal(total, 3)
  assert.deepEqual(hits.map((h) => [h.name, h.msgs.map((x) => x.id)]), [
    ['Ana', ['3', '2', '1']],
    ['Pizza Place', []],
  ])
})
