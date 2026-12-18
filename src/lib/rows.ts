import { dayKey } from './format.ts'
import type { Msg } from './types.ts'

export type Row =
  | { kind: 'day'; ts: number }
  | { kind: 'msg'; msg: Msg; first: boolean; ts: number }

/** Interleaves day separators; `first` marks the first bubble of a same-author run within a day. */
export function buildRows(msgs: readonly Msg[]): Row[] {
  const rows: Row[] = []
  let prevDay = ''
  let prev: Msg | null = null
  for (const msg of msgs) {
    const d = dayKey(msg.ts)
    if (d !== prevDay) {
      rows.push({ kind: 'day', ts: msg.ts })
      prevDay = d
      prev = null
    }
    const first = !prev || prev.mine !== msg.mine || prev.name !== msg.name
    rows.push({ kind: 'msg', msg, first, ts: msg.ts })
    prev = msg
  }
  return rows
}

/** Index of the first element with ts >= target, in an array sorted by ts. */
export function lowerBound(msgs: readonly Msg[], target: number): number {
  let lo = 0
  let hi = msgs.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (msgs[mid].ts < target) lo = mid + 1
    else hi = mid
  }
  return lo
}

export function inRange(msgs: readonly Msg[], lo: number, hi: number): readonly Msg[] {
  if (lo === -Infinity && hi === Infinity) return msgs
  return msgs.slice(lowerBound(msgs, lo), lowerBound(msgs, hi))
}

export function groupByContact(msgs: Iterable<Msg>): Map<string, Msg[]> {
  const out = new Map<string, Msg[]>()
  for (const m of msgs) {
    const list = out.get(m.name)
    if (list) list.push(m)
    else out.set(m.name, [m])
  }
  for (const list of out.values()) list.sort((a, b) => a.ts - b.ts)
  return out
}
