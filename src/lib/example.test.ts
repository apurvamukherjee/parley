import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { parseLine } from './parse.ts'

test('the bundled example parses with no invalid lines', () => {
  const lines = readFileSync(new URL('../../public/examples/example-chats.jsonl', import.meta.url), 'utf8')
    .split('\n')
    .filter((l) => l.trim())
  const msgs = lines.map((l, i) => parseLine(l, i))
  assert.ok(lines.length > 0)
  assert.equal(msgs.filter((m) => m === null).length, 0)
  assert.ok(msgs.some((m) => m?.mine) && msgs.some((m) => m && !m.mine))
})
