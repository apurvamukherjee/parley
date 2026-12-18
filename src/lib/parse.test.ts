import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hashKey, lineChunks, parseLine, toJsonl } from './parse.ts'

test('parseLine validates shape and rejects junk', () => {
  const m = parseLine('{"name":"Ana","mine":false,"at":"2024-03-01T10:00:00Z","text":"hi"}')
  assert.equal(m?.name, 'Ana')
  assert.equal(m?.ts, Date.parse('2024-03-01T10:00:00Z'))
  assert.equal(parseLine('not json'), null)
  assert.equal(parseLine('[1,2]'), null)
  assert.equal(parseLine('{"name":"A","mine":"yes","at":"2024-01-01","text":"x"}'), null)
  assert.equal(parseLine('{"name":"A","mine":true,"at":"nope","text":"x"}'), null)
})

test('hash is stable and field-separated', () => {
  assert.equal(hashKey('a', 'b', 'c'), hashKey('a', 'b', 'c'))
  assert.notEqual(hashKey('ab', '', 'c'), hashKey('a', 'b', 'c'))
})

test('lineChunks reassembles lines split across chunks, handles CRLF and no trailing newline', async () => {
  const enc = new TextEncoder()
  const pieces = ['{"a":1}\r\n{"b"', ':2}\n\n', '{"c":3}']
  const stream = new ReadableStream<Uint8Array>({
    start(c) {
      for (const p of pieces) c.enqueue(enc.encode(p))
      c.close()
    },
  })
  const lines: string[] = []
  for await (const chunk of lineChunks(stream)) lines.push(...chunk)
  assert.deepEqual(lines, ['{"a":1}', '{"b":2}', '{"c":3}'])
})

test('toJsonl applies overrides and round-trips', () => {
  const m = parseLine('{"name":"Ana","mine":true,"at":"2024-03-01T10:00:00Z","text":"a\\nb"}')
  assert.ok(m)
  const out = toJsonl([m], new Map([[m.id, 'edited']]))
  assert.equal(parseLine(out.trim())?.text, 'edited')
  assert.equal(parseLine(toJsonl([m], new Map()).trim())?.id, m.id)
})
