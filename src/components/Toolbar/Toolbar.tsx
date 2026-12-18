import { useRef, type RefObject } from 'react'
import styles from './Toolbar.module.css'
import { FILE_ACCEPT } from '../../lib/accept.ts'

const PATHS = {
  import: 'M10 3v9m0 0L6.5 8.5M10 12l3.5-3.5M4 13v2.5A1.5 1.5 0 0 0 5.5 17h9a1.5 1.5 0 0 0 1.5-1.5V13',
  export: 'M10 12V3m0 0L6.5 6.5M10 3l3.5 3.5M4 10v5.5A1.5 1.5 0 0 0 5.5 17h9a1.5 1.5 0 0 0 1.5-1.5V10',
  sun: 'M10 6.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7ZM10 2v1.5m0 13V18M2 10h1.5m13 0H18M4.3 4.3l1.1 1.1m9.2 9.2 1.1 1.1M4.3 15.7l1.1-1.1m9.2-9.2 1.1-1.1',
  moon: 'M16.5 12.2A6.5 6.5 0 0 1 7.8 3.5a6.5 6.5 0 1 0 8.7 8.7Z',
  search: 'M8.5 14a5.5 5.5 0 1 0 0-11 5.5 5.5 0 0 0 0 11Zm8.5 3-4.2-4.2',
  filter: 'M3.5 6h13M6 10h8m-5.5 4h3',
  calendar: 'M4.5 5h11A1.5 1.5 0 0 1 17 6.5v9a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 3 15.5v-9A1.5 1.5 0 0 1 4.5 5ZM3 8.5h14M7 3v3m6-3v3',
  clear: 'M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm-2.5-10.5 5 5m0-5-5 5',
  refresh: 'M16 10a6 6 0 1 1-1.8-4.3M16 3.5V7h-3.5',
  more: 'M10 18a8 8 0 1 0 0-16 8 8 0 0 0 0 16ZM6.6 10h.01M10 10h.01m3.4 0h.01',
  replace: 'M4 9a6 6 0 0 1 10.3-3.3L16 7.5M16 3.5v4h-4M16 11a6 6 0 0 1-10.3 3.3L4 12.5m0 4v-4h4',
  archive: 'M3.5 4.5h13v3h-13zM4.5 7.5v7.5A1.5 1.5 0 0 0 6 16.5h8a1.5 1.5 0 0 0 1.5-1.5V7.5M8.5 10.5h3',
  trash: 'M4 6h12M8 6V4.5h4V6m-6.5 0 .7 9.6A1.5 1.5 0 0 0 7.7 17h4.6a1.5 1.5 0 0 0 1.5-1.4L14.5 6',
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
  onAddFiles: (files: File[]) => void
  onReplaceFiles: (files: File[]) => void
  onRefresh: () => void
  onExportView: (() => void) | null
  onExportAll: (() => void) | null
  onDeleteAll: (() => void) | null
  theme: 'dark' | 'light'
  onToggleTheme: () => void
}

function FilePicker({ pickRef, onFiles }: { pickRef: RefObject<HTMLInputElement | null>; onFiles: (files: File[]) => void }) {
  return (
    <input
      ref={pickRef}
      type="file"
      multiple
      accept={FILE_ACCEPT}
      hidden
      onChange={(e) => {
        const files = [...(e.currentTarget.files ?? [])]
        e.currentTarget.value = ''
        if (files.length) onFiles(files)
      }}
    />
  )
}

export function Toolbar(p: ToolbarProps) {
  const addRef = useRef<HTMLInputElement>(null)
  const replaceRef = useRef<HTMLInputElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const nextTheme = p.theme === 'dark' ? 'light' : 'dark'

  const fromMenu = (action: () => void) => () => {
    menuRef.current?.hidePopover()
    action()
  }

  return (
    <header className={styles.toolbar}>
      <div className={styles.titles}>
        <span key={p.title} className={styles.title}>
          {p.title}
        </span>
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
        <button className={styles.tool} onClick={() => addRef.current?.click()} aria-label="Add files" title="Add files (merged by date and time)">
          <Icon name="import" size={17} />
        </button>
        <button
          className={styles.tool}
          onClick={p.onExportView ?? undefined}
          disabled={!p.onExportView}
          aria-label="Export this view"
          title="Export this view as .jsonl"
        >
          <Icon name="export" size={17} />
        </button>
        <button className={styles.tool} onClick={p.onRefresh} aria-label="Refresh" title="Reload saved messages">
          <Icon name="refresh" size={17} />
        </button>
        <button
          className={styles.tool}
          popoverTarget="more-actions"
          aria-label="More actions"
          title="More actions"
          onClick={(e) => {
            // Popovers open centred; pin this one under its button instead.
            const r = e.currentTarget.getBoundingClientRect()
            menuRef.current?.style.setProperty('top', `${r.bottom + 6}px`)
            menuRef.current?.style.setProperty('right', `${window.innerWidth - r.right}px`)
          }}
        >
          <Icon name="more" size={17} />
        </button>
        <button className={styles.tool} onClick={p.onToggleTheme} aria-label={`Use ${nextTheme} appearance`} title={`Use ${nextTheme} appearance`}>
          <Icon name={p.theme === 'dark' ? 'sun' : 'moon'} size={17} />
        </button>
      </div>
      <div id="more-actions" ref={menuRef} popover="auto" className={styles.menu}>
        <button className={styles.menuItem} onClick={() => {
            menuRef.current?.hidePopover()
            addRef.current?.click()
          }}>
          <Icon name="import" size={15} />
          Add files…
          <span className={styles.menuHint}>merge</span>
        </button>
        <button className={styles.menuItem} onClick={() => {
            menuRef.current?.hidePopover()
            replaceRef.current?.click()
          }}>
          <Icon name="replace" size={15} />
          Replace with new files…
        </button>
        <hr className={styles.menuSep} />
        <button className={styles.menuItem} onClick={p.onExportView ? fromMenu(p.onExportView) : undefined} disabled={!p.onExportView}>
          <Icon name="export" size={15} />
          Export this view
        </button>
        <button className={styles.menuItem} onClick={p.onExportAll ? fromMenu(p.onExportAll) : undefined} disabled={!p.onExportAll}>
          <Icon name="archive" size={15} />
          Export everything
        </button>
        <button className={styles.menuItem} onClick={fromMenu(p.onRefresh)}>
          <Icon name="refresh" size={15} />
          Refresh
        </button>
        <hr className={styles.menuSep} />
        <button
          className={`${styles.menuItem} ${styles.danger}`}
          onClick={p.onDeleteAll ? fromMenu(p.onDeleteAll) : undefined}
          disabled={!p.onDeleteAll}
        >
          <Icon name="trash" size={15} />
          Delete all data…
        </button>
      </div>
      <FilePicker pickRef={addRef} onFiles={p.onAddFiles} />
      <FilePicker pickRef={replaceRef} onFiles={p.onReplaceFiles} />
    </header>
  )
}
