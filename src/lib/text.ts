export type Part = { text: string; href?: string }

const URL_RE = /https?:\/\/[^\s<>"]+/g
const TRAILING = /[.,;:!?'")\]}]+$/

/** Only http(s) URLs become links, so no javascript: hrefs can come from imported text. */
export function splitLinks(s: string): Part[] {
  const parts: Part[] = []
  let last = 0
  for (const m of s.matchAll(URL_RE)) {
    const url = m[0].replace(TRAILING, '')
    const start = m.index
    if (start > last) parts.push({ text: s.slice(last, start) })
    parts.push({ text: url, href: url })
    last = start + url.length
  }
  if (last < s.length) parts.push({ text: s.slice(last) })
  return parts
}

/** Short excerpt around the first case-insensitive match of `q`. */
export function snippet(s: string, q: string, radius = 40): [string, string, string] | null {
  const i = s.toLowerCase().indexOf(q.toLowerCase())
  if (i < 0) return null
  const start = Math.max(0, i - radius)
  const end = Math.min(s.length, i + q.length + radius * 2)
  return [
    (start > 0 ? '…' : '') + s.slice(start, i),
    s.slice(i, i + q.length),
    s.slice(i + q.length, end) + (end < s.length ? '…' : ''),
  ]
}
