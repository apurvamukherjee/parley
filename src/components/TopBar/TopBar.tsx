import { useRef, type RefObject } from 'react'
import styles from './TopBar.module.css'

type Props = {
  searchRef: RefObject<HTMLInputElement | null>
  query: string
  onQuery: (q: string) => void
  from: string
  to: string
  onRange: (from: string, to: string) => void
  contactFilter: string
  onContactFilter: (f: string) => void
  onImport: (files: File[]) => void
  onExport: (() => void) | null
  theme: 'dark' | 'light'
  onToggleTheme: () => void
}

export function TopBar(p: Props) {
  const fileRef = useRef<HTMLInputElement>(null)
  return (
    <header className={styles.bar}>
      <input
        ref={p.searchRef}
        className={styles.search}
        type="search"
        placeholder="Search messages and contacts  ⌘F"
        aria-label="Search messages and contacts"
        value={p.query}
        onChange={(e) => p.onQuery(e.target.value)}
      />
      <div className={styles.group} role="group" aria-label="Date range">
        <input type="date" aria-label="From date" value={p.from} max={p.to || undefined} onChange={(e) => p.onRange(e.target.value, p.to)} />
        <span className={styles.muted}>–</span>
        <input type="date" aria-label="To date" value={p.to} min={p.from || undefined} onChange={(e) => p.onRange(p.from, e.target.value)} />
        {(p.from || p.to) && (
          <button className={styles.clear} onClick={() => p.onRange('', '')} aria-label="Clear date range">
            ✕
          </button>
        )}
      </div>
      <div className={styles.group}>
        <input
          placeholder="Filter contacts"
          aria-label="Filter contacts"
          value={p.contactFilter}
          onChange={(e) => p.onContactFilter(e.target.value)}
        />
        {p.contactFilter && (
          <button className={styles.clear} onClick={() => p.onContactFilter('')} aria-label="Clear contact filter">
            ✕
          </button>
        )}
      </div>
      <span className={styles.spacer} />
      <button className={styles.button} onClick={() => fileRef.current?.click()}>
        Import
      </button>
      <input
        ref={fileRef}
        type="file"
        multiple
        accept=".jsonl,.ndjson,.json,.txt"
        hidden
        onChange={(e) => {
          p.onImport([...(e.currentTarget.files ?? [])])
          e.currentTarget.value = ''
        }}
      />
      <button className={styles.button} onClick={p.onExport ?? undefined} disabled={!p.onExport}>
        Export
      </button>
      <button
        className={styles.button}
        onClick={p.onToggleTheme}
        aria-label={`Switch to ${p.theme === 'dark' ? 'light' : 'dark'} theme`}
      >
        {p.theme === 'dark' ? '☀' : '☾'}
      </button>
    </header>
  )
}
