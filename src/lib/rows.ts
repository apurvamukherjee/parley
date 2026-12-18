import { dayKey } from './format.ts'
import type { Msg } from './types.ts'

type MsgRow = { kind: 'msg'; msg: Msg; first: boolean; last: boolean; ts: number }
export type Row = { kind: 'day'; ts: number } | MsgRow

/** Interleaves day separators; `first`/`last` mark the ends of a same-author run within a day. */
export function buildRows(msgs: readonly Msg[]): Row[] {
  const rows: Row[] = []
  let prevDay = ''
  let prev: MsgRow | null = null
  for (const msg of msgs) {
    const d = dayKey(msg.ts)
    if (d !== prevDay) {
      rows.push({ kind: 'day', ts: msg.ts })
      prevDay = d
      prev = null
    }
    const first = !prev || prev.msg.mine !== msg.mine || prev.msg.name !== msg.name
    if (prev && !first) prev.last = false
    const row: MsgRow = { kind: 'msg', msg, first, last: true, ts: msg.ts }
    rows.push(row)
    prev = row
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

/** Date and time first; messages sharing a timestamp keep their order from the file. */
export const byTime = (a: Msg, b: Msg) => a.ts - b.ts || a.seq - b.seq

export function groupByContact(msgs: Iterable<Msg>): Map<string, Msg[]> {
  const out = new Map<string, Msg[]>()
  for (const m of msgs) {
    const list = out.get(m.name)
    if (list) list.push(m)
    else out.set(m.name, [m])
  }
  for (const list of out.values()) list.sort(byTime)
  return out
}
