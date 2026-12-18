import type { Msg } from './types.ts'

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/
const SPACE_SEPARATED = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})/

/**
 * Epoch ms for an export timestamp. Values without an offset are read as local time, including
 * date-only ones (which Date.parse would otherwise read as UTC), and "YYYY-MM-DD HH:MM" works in every browser.
 */
export function parseAt(at: string): number | null {
  const s = at.trim()
  const ts = Date.parse(DATE_ONLY.test(s) ? `${s}T00:00` : s.replace(SPACE_SEPARATED, '$1T$2'))
  return Number.isNaN(ts) ? null : ts
}

// 64-bit cyrb53-style hash: synchronous and fast enough for 100k lines, unlike crypto.subtle.
// Keyed on the parsed instant, so "…Z" and "…+00:00" spellings of the same moment dedupe.
export function hashKey(name: string, ts: number, text: string): string {
  const s = `${name}\u0000${ts}\u0000${text}`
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

/** `seq` is the line's position in its import; it orders messages that share a timestamp. */
export function toMsg(raw: unknown, seq = 0): Msg | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { name, mine, at, text } = raw as Record<string, unknown>
  if (typeof name !== 'string' || typeof at !== 'string' || typeof text !== 'string') return null
  if (mine !== undefined && typeof mine !== 'boolean') return null
  const ts = parseAt(at)
  if (ts === null) return null
  return { id: hashKey(name, ts, text), name, mine: mine === true, at, text, ts, seq }
}

export function parseLine(line: string, seq = 0): Msg | null {
  try {
    return toMsg(JSON.parse(line), seq)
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
