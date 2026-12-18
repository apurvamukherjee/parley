import { useEffect, type CSSProperties } from 'react'
import { List, useListRef, type RowComponentProps } from 'react-window'
import { fmtShort } from '../../lib/format.ts'
import type { Msg, Overrides } from '../../lib/types.ts'
import styles from './Sidebar.module.css'

export type Contact = { name: string; msgs: readonly Msg[] }

type RowProps = {
  contacts: readonly Contact[]
  current: string | null
  overrides: Overrides
  onSelect: (name: string) => void
}

const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => [...w][0] ?? '')
    .join('')
    .toUpperCase()

function ContactRow({ index, style, ariaAttributes, contacts, current, overrides, onSelect }: RowComponentProps<RowProps>) {
  const c = contacts[index]
  const last = c.msgs[c.msgs.length - 1]
  const text = (overrides.get(last.id) ?? last.text).slice(0, 140)
  return (
    <div style={{ ...style, '--i': Math.min(index, 16) } as CSSProperties} {...ariaAttributes} className={styles.row}>
      <button
        className={styles.item}
        aria-current={c.name === current ? 'true' : undefined}
        onClick={() => onSelect(c.name)}
      >
        <span className={styles.avatar} aria-hidden>
          {initials(c.name)}
        </span>
        <span className={styles.lines}>
        <span className={styles.line}>
          <span className={styles.name}>{c.name}</span>
          <span className={styles.date}>{fmtShort(last.ts)}</span>
        </span>
        <span className={styles.line}>
          <span className={styles.preview}>
            {last.mine && 'You: '}
            {text}
          </span>
          <span className={styles.count}>{c.msgs.length.toLocaleString()}</span>
        </span>
        </span>
      </button>
    </div>
  )
}

export function Sidebar({ contacts, current, overrides, onSelect }: RowProps) {
  const listRef = useListRef(null)
  const index = contacts.findIndex((c) => c.name === current)

  useEffect(() => {
    if (index >= 0) listRef.current?.scrollToRow({ index, align: 'smart' })
  }, [index, listRef])

  if (!contacts.length) return <p className={styles.empty}>No conversations match the filters.</p>
  return (
    <List
      listRef={listRef}
      className={styles.list}
      rowComponent={ContactRow}
      rowCount={contacts.length}
      rowHeight={62}
      rowProps={{ contacts, current, overrides, onSelect }}
    />
  )
}
