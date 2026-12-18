import { useRef, type RefObject } from 'react'
import styles from './Toolbar.module.css'

const PATHS = {
  import: 'M10 3v9m0 0L6.5 8.5M10 12l3.5-3.5M4 13v2.5A1.5 1.5 0 0 0 5.5 17h9a1.5 1.5 0 0 0 1.5-1.5V13',
  export: 'M10 12V3m0 0L6.5 6.5M10 3l3.5 3.5M4 10v5.5A1.5 1.5 0 0 0 5.5 17h9a1.5 1.5 0 0 0 1.5-1.5V10',
  sun: 'M10 6.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7ZM10 2v1.5m0 13V18M2 10h1.5m13 0H18M4.3 4.3l1.1 1.1m9.2 9.2 1.1 1.1M4.3 15.7l1.1-1.1m9.2-9.2 1.1-1.1',
  moon: 'M16.5 12.2A6.5 6.5 0 0 1 7.8 3.5a6.5 6.5 0 1 0 8.7 8.7Z',
  search: 'M8.5 14a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11Zm8.5 3-4.2-4.2',
  filter: 'M3.5 6h13M6 10h8m-5.5 4h3',
  calendar: 'M4.5 5h11A1.5 1.5 0 0 1 17 6.5v9a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 15.5v-9A1.5 1.5 0 0 1 4.5 5ZM3 8.5h14M7 3v3m6-3v3',
  clear: 'M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm-2.5-10.5 5 5m0-5-5 5',
} as const

export function Icon({ name, size = 16 }: { name: keyof typeof PATHS; size?: number }) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} aria-hidden fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d={PATHS[name]} />
    </svg>
  )
}

function ClearButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button className={styles.clear} onClick={onClick} aria-label={label} title={label}>
      <Icon name="clear" size={14} />
    </button>
  )
}

export function TrafficLights({ zoomed, onZoom }: { zoomed: boolean; onZoom: () => void }) {
  return (
    <div className={styles.lights}>
      <span className={styles.close} aria-hidden />
      <span className={styles.minimize} aria-hidden />
      <button
        className={styles.zoom}
        onClick={onZoom}
        aria-label={zoomed ? 'Exit full window' : 'Fill the screen'}
        title={zoomed ? 'Exit full window' : 'Fill the screen'}
      />
    </div>
  )
}

type SearchProps = {
  searchRef: RefObject<HTMLInputElement | null>
  query: string
  onQuery: (q: string) => void
}

export function SearchField({ searchRef, query, onQuery }: SearchProps) {
  return (
    <label className={styles.field}>
      <Icon name="search" size={14} />
      <input
        ref={searchRef}
        type="search"
        placeholder="Search"
        aria-label="Search messages and contacts"
        title="Search messages and contacts (⌘F)"
        value={query}
        onChange={(e) => onQuery(e.target.value)}
      />
      {query && <ClearButton label="Clear search" onClick={() => onQuery('')} />}
    </label>
  )
}

type ToolbarProps = {
  title: string
  subtitle: string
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

export function Toolbar(p: ToolbarProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const nextTheme = p.theme === 'dark' ? 'light' : 'dark'
  return (
    <header className={styles.toolbar}>
      <div className={styles.titles}>
        <span className={styles.title}>{p.title}</span>
        {p.subtitle && <span className={styles.subtitle}>{p.subtitle}</span>}
      </div>
      <label className={`${styles.field} ${styles.compact}`}>
        <Icon name="filter" size={14} />
        <input
          placeholder="Filter contacts"
          aria-label="Filter contacts"
          value={p.contactFilter}
          onChange={(e) => p.onContactFilter(e.target.value)}
        />
        {p.contactFilter && <ClearButton label="Clear contact filter" onClick={() => p.onContactFilter('')} />}
      </label>
      <div className={`${styles.field} ${styles.dates}`} role="group" aria-label="Date range">
        <Icon name="calendar" size={14} />
        <input type="date" aria-label="From date" value={p.from} max={p.to || undefined} onChange={(e) => p.onRange(e.target.value, p.to)} />
        <span className={styles.dash}>–</span>
        <input type="date" aria-label="To date" value={p.to} min={p.from || undefined} onChange={(e) => p.onRange(p.from, e.target.value)} />
        {(p.from || p.to) && <ClearButton label="Clear date range" onClick={() => p.onRange('', '')} />}
      </div>
      <div className={styles.buttons}>
        <button className={styles.tool} onClick={() => fileRef.current?.click()} aria-label="Import files" title="Import files">
          <Icon name="import" size={17} />
        </button>
        <button
          className={styles.tool}
          onClick={p.onExport ?? undefined}
          disabled={!p.onExport}
          aria-label="Export this view as .jsonl"
          title="Export this view as .jsonl"
        >
          <Icon name="export" size={17} />
        </button>
        <button className={styles.tool} onClick={p.onToggleTheme} aria-label={`Use ${nextTheme} appearance`} title={`Use ${nextTheme} appearance`}>
          <Icon name={p.theme === 'dark' ? 'sun' : 'moon'} size={17} />
        </button>
      </div>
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
    </header>
  )
}
