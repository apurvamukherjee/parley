const time = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
const day = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
const short = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: '2-digit' })

export const fmtTime = (ts: number) => time.format(ts)
export const fmtDay = (ts: number) => day.format(ts)

export function fmtShort(ts: number): string {
  return dayKey(ts) === dayKey(Date.now()) ? fmtTime(ts) : short.format(ts)
}

export function dayKey(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
}

/** `yyyy-mm-dd` from a date input → local-midnight bounds; `to` is inclusive of that whole day. */
export function rangeBounds(from: string, to: string): [number, number] {
  const lo = from ? new Date(`${from}T00:00`).getTime() : -Infinity
  let hi = Infinity
  if (to) {
    const d = new Date(`${to}T00:00`)
    d.setDate(d.getDate() + 1)
    hi = d.getTime()
  }
  return [lo, hi]
}
