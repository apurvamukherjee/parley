import type { Msg, Overrides } from './types.ts'

export type Hit = { name: string; msgs: Msg[] }

// shortcut: hard cap on hits so the result list stays cheap to render; add paging/virtualization if people need more.
export const HIT_LIMIT = 500

/** Groups by contact, newest hits first; a contact whose name matches is included even without message hits. */
export function search(
  contacts: readonly { name: string; msgs: readonly Msg[] }[],
  q: string,
  overrides: Overrides,
): { hits: Hit[]; total: number } {
  const needle = q.toLowerCase()
  const hits: Hit[] = []
  let total = 0
  for (const c of contacts) {
    const msgs: Msg[] = []
    for (let i = c.msgs.length - 1; i >= 0 && total < HIT_LIMIT; i--) {
      const m = c.msgs[i]
      if ((overrides.get(m.id) ?? m.text).toLowerCase().includes(needle)) {
        msgs.push(m)
        total++
      }
    }
    if (msgs.length || c.name.toLowerCase().includes(needle)) hits.push({ name: c.name, msgs })
  }
  return { hits, total }
}
