import type { Msg } from './types.ts'

// 64-bit cyrb53-style hash: synchronous and fast enough for 100k lines, unlike crypto.subtle.
export function hashKey(name: string, at: string, text: string): string {
  const s = `${name}\u0000${at}\u0000${text}`
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (h2 >>> 0).toString(36) + '.' + (h1 >>> 0).toString(36)
}

export function toMsg(raw: unknown): Msg | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { name, mine, at, text } = raw as Record<string, unknown>
  if (typeof name !== 'string' || typeof at !== 'string' || typeof text !== 'string') return null
  if (mine !== undefined && typeof mine !== 'boolean') return null
  const ts = Date.parse(at)
  if (Number.isNaN(ts)) return null
  return { id: hashKey(name, at, text), name, mine: mine === true, at, text, ts }
}

export function parseLine(line: string): Msg | null {
  try {
    return toMsg(JSON.parse(line))
  } catch (e) {
    if (e instanceof SyntaxError) return null
    throw e
  }
}

/** Yields the complete, non-blank lines of each decoded chunk. */
export async function* lineChunks(stream: ReadableStream<ArrayBuffer | ArrayBufferView>): AsyncGenerator<string[]> {
  const reader = stream.pipeThrough(new TextDecoderStream()).getReader()
  let rest = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    const parts = (rest + value).split('\n')
    rest = parts.pop() ?? ''
    yield parts.map((l) => l.trim()).filter(Boolean)
  }
  if (rest.trim()) yield [rest.trim()]
}

export function toJsonl(msgs: readonly Msg[], overrides: ReadonlyMap<string, string>): string {
  return msgs
    .map((m) => JSON.stringify({ name: m.name, mine: m.mine, at: m.at, text: overrides.get(m.id) ?? m.text }))
    .join('\n') + '\n'
}
