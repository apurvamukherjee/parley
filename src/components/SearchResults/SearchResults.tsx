import { fmtShort } from '../../lib/format.ts'
import { HIT_LIMIT, type Hit } from '../../lib/search.ts'
import { snippet } from '../../lib/text.ts'
import type { Overrides } from '../../lib/types.ts'
import styles from './SearchResults.module.css'

type Props = {
  hits: Hit[]
  total: number
  query: string
  overrides: Overrides
  onOpen: (name: string, id: string | null) => void
}

function Highlight({ text, query }: { text: string; query: string }) {
  const s = snippet(text, query)
  if (!s) return <>{text}</>
  return (
    <>
      {s[0]}
      <mark>{s[1]}</mark>
      {s[2]}
    </>
  )
}

export function SearchResults({ hits, total, query, overrides, onOpen }: Props) {
  if (!hits.length) return <p className={styles.note}>No matches for “{query}”.</p>
  return (
    <div className={styles.wrap}>
      <p className={styles.note}>
        {total >= HIT_LIMIT ? `First ${HIT_LIMIT} matches` : `${total} ${total === 1 ? 'match' : 'matches'}`} in{' '}
        {hits.length} {hits.length === 1 ? 'conversation' : 'conversations'}
      </p>
      {hits.map((h) => (
        <section key={h.name}>
          <button className={styles.group} onClick={() => onOpen(h.name, null)}>
            <span className={styles.name}>
              <Highlight text={h.name} query={query} />
            </span>
            <span className={styles.count}>{h.msgs.length}</span>
          </button>
          {h.msgs.map((m) => (
            <button key={m.id} className={styles.hit} onClick={() => onOpen(h.name, m.id)}>
              <span className={styles.when}>
                {m.mine ? 'You · ' : ''}
                {fmtShort(m.ts)}
              </span>
              <span className={styles.text}>
                <Highlight text={overrides.get(m.id) ?? m.text} query={query} />
              </span>
            </button>
          ))}
        </section>
      ))}
    </div>
  )
}
