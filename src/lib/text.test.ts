import assert from 'node:assert/strict'
import { test } from 'node:test'
import { snippet, splitLinks } from './text.ts'

test('splitLinks finds http(s) URLs and drops trailing punctuation', () => {
  assert.deepEqual(splitLinks('see https://x.io/a?b=1. ok'), [
    { text: 'see ' },
    { text: 'https://x.io/a?b=1', href: 'https://x.io/a?b=1' },
    { text: '. ok' },
  ])
  assert.deepEqual(splitLinks('javascript:alert(1)'), [{ text: 'javascript:alert(1)' }])
})

test('snippet is case-insensitive and preserves original case', () => {
  assert.deepEqual(snippet('Hello World', 'world'), ['Hello ', 'World', ''])
  assert.equal(snippet('abc', 'z'), null)
})
