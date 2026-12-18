import { useEffect, useLayoutEffect, useMemo, useRef, useState, type UIEvent } from 'react'
import { List, useDynamicRowHeight, useListRef, type RowComponentProps } from 'react-window'
import { fmtDay, fmtTime } from '../../lib/format.ts'
import { buildRows, type Row } from '../../lib/rows.ts'
import { splitLinks } from '../../lib/text.ts'
import type { Msg, Overrides } from '../../lib/types.ts'
import styles from './Thread.module.css'

/** A new object per jump, so clicking the same search hit twice scrolls again. */
export type Focus = { id: string }

type Props = {
  name: string
  msgs: readonly Msg[]
  overrides: Overrides
  draft: string
  onDraft: (text: string) => void
  onEdit: (m: Msg, text: string) => void
  focus: Focus | null
}

type RowProps = {
  rows: Row[]
  overrides: Overrides
  editingId: string | null
  focusId: string | null
  setEditingId: (id: string | null) => void
  onEdit: (m: Msg, text: string) => void
}

const cx = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ')

function Linkified({ text }: { text: string }) {
  return (
    <span className={styles.text}>
      {splitLinks(text).map((p, i) =>
        p.href ? (
          <a key={i} href={p.href} target="_blank" rel="noopener noreferrer">
            {p.text}
          </a>
        ) : (
          p.text
        ),
      )}
    </span>
  )
}

function EditBox({ initial, onDone }: { initial: string; onDone: (text: string | null) => void }) {
  const [value, setValue] = useState(initial)
  // Escape unmounts the textarea, which can also fire blur; only the first outcome counts.
  const finished = useRef(false)
  const finish = (text: string | null) => {
    if (finished.current) return
    finished.current = true
    onDone(text)
  }
  const ref = useRef<HTMLTextAreaElement>(null)
  // autoFocus fires before the value is in place, leaving the caret at the start; focus once mounted instead.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.focus()
    el.setSelectionRange(el.value.length, el.value.length)
  }, [])
  return (
    <textarea
      ref={ref}
      className={styles.edit}
      aria-label="Edit message"
      value={value}
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => finish(value)}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          finish(null)
        } else if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault()
          finish(value)
        }
      }}
    />
  )
}

function ThreadRow({ index, style, ariaAttributes, rows, overrides, editingId, focusId, setEditingId, onEdit }: RowComponentProps<RowProps>) {
  const r = rows[index]
  if (r.kind === 'day') {
    return (
      <div style={style} {...ariaAttributes} className={styles.dayRow}>
        <span className={styles.day}>{fmtDay(r.ts)}</span>
      </div>
    )
  }
  const m = r.msg
  const edited = overrides.get(m.id)
  const text = edited ?? m.text
  return (
    <div style={style} {...ariaAttributes} className={cx(styles.row, m.mine && styles.mine, r.first && styles.first, r.last && styles.last)}>
      {r.first && <div className={styles.author}>{m.mine ? 'You' : m.name}</div>}
      <div
        className={cx(styles.bubble, focusId === m.id && styles.focused, editingId === m.id && styles.editing)}
        onDoubleClick={() => setEditingId(m.id)}
        title="Double-click to edit"
      >
        {editingId === m.id ? (
          <EditBox
            initial={text}
            onDone={(t) => {
              setEditingId(null)
              if (t !== null && t !== text) onEdit(m, t)
            }}
          />
        ) : (
          <Linkified text={text} />
        )}
        <span className={styles.meta}>
          {edited !== undefined && (
            <button className={styles.dot} onClick={() => onEdit(m, m.text)} title="Edited · click to revert" aria-label="Revert edit" />
          )}
          <time dateTime={m.at}>{fmtTime(m.ts)}</time>
        </span>
      </div>
    </div>
  )
}

export function Thread({ name, msgs, overrides, draft, onDraft, onEdit, focus }: Props) {
  const rows = useMemo(() => buildRows(msgs), [msgs])
  const listRef = useListRef(null)
  const heightKey = `${msgs.length}|${msgs[0]?.id}`
  const rowHeight = useDynamicRowHeight({ defaultRowHeight: 52, key: heightKey })
  const [editingId, setEditingId] = useState<string | null>(null)
  const [atBottom, setAtBottom] = useState(true)
  const [topIndex, setTopIndex] = useState(0)

  const target = focus ? rows.findIndex((r) => r.kind === 'msg' && r.msg.id === focus.id) : -1

  useEffect(() => {
    if (!rows.length) return
    const index = target >= 0 ? target : rows.length - 1
    const align = target >= 0 ? 'center' : 'end'
    let frames = 0
    let raf = 0
    // Dynamic heights are only known once rows render, so re-aim for a few frames while measurements settle.
    const aim = () => {
      listRef.current?.scrollToRow({ index, align })
      if (++frames < 8) raf = requestAnimationFrame(aim)
    }
    aim()
    return () => cancelAnimationFrame(raf)
  }, [heightKey, focus, target, rows.length, listRef])

  const onScroll = (e: UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget
    setAtBottom(el.scrollHeight - el.scrollTop - el.clientHeight < 120)
  }

  const top = rows[topIndex]
  // Hidden while an inline separator is at the top, so the two labels never stack.
  const showSticky = top?.kind === 'msg' && rows[topIndex + 1]?.kind !== 'day'
  return (
    <section className={styles.thread} aria-label={`Conversation with ${name}`}>
      <div className={styles.body}>
        {rows.length ? (
          <List
            listRef={listRef}
            className={styles.list}
            rowComponent={ThreadRow}
            rowCount={rows.length}
            rowHeight={rowHeight}
            rowProps={{ rows, overrides, editingId, focusId: focus?.id ?? null, setEditingId, onEdit }}
            onRowsRendered={(visible) => setTopIndex(visible.startIndex)}
            onScroll={onScroll}
            overscanCount={6}
          />
        ) : (
          <p className={styles.empty}>No messages in this date range.</p>
        )}
        {showSticky && (
          <div className={styles.sticky} aria-hidden>
            <span className={styles.stickyLabel}>{fmtDay(top.ts)}</span>
          </div>
        )}
        {!atBottom && rows.length > 0 && (
          <button
            className={styles.pill}
            onClick={() =>
              listRef.current?.scrollToRow({
                index: rows.length - 1,
                align: 'end',
                behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
              })
            }
          >
            Jump to latest
            <svg viewBox="0 0 20 20" width="12" height="12" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M10 4v12m0 0-5-5m5 5 5-5" />
            </svg>
          </button>
        )}
      </div>
      <footer className={styles.composer}>
        <textarea
          className={styles.draft}
          rows={1}
          placeholder={`Draft to ${name}`}
          aria-label={`Draft to ${name}`}
          value={draft}
          onChange={(e) => onDraft(e.target.value)}
        />
        <span className={styles.hint}>{draft ? 'Saved on this device' : 'Drafts are never sent'}</span>
      </footer>
    </section>
  )
}
