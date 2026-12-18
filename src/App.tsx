import { useDeferredValue, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import styles from './App.module.css'
import { ConfirmDialog, type Confirm } from './components/ConfirmDialog/ConfirmDialog'
import { DropZone } from './components/DropZone/DropZone'
import { SearchResults } from './components/SearchResults/SearchResults'
import { Sidebar, type Contact } from './components/Sidebar/Sidebar'
import { Thread, type Focus } from './components/Thread/Thread'
import { SearchField, Toolbar, TrafficLights } from './components/Toolbar/Toolbar'
import * as db from './lib/db.ts'
import { rangeBounds } from './lib/format.ts'
import { lineChunks, parseLine, toJsonl } from './lib/parse.ts'
import { dismissPreloader } from './lib/preloader.ts'
import { byTime, groupByContact, inRange } from './lib/rows.ts'
import { search } from './lib/search.ts'
import type { Msg } from './lib/types.ts'

type Progress = { file: string; lines: number; skipped: number }
type Theme = 'dark' | 'light'
type Notice = { title: string; body: string; error?: boolean }

const BATCH = 2000
const EXAMPLE_URL = '/examples/example-chats.jsonl'
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/x-ndjson' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name.replace(/[\\/:*?"<>|]/g, '_')
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function App() {
  const byId = useRef(new Map<string, Msg>())
  const [byContact, setByContact] = useState<Map<string, Msg[]>>(new Map())
  const [booted, setBooted] = useState(false)
  const [progress, setProgress] = useState<Progress | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [zoomed, setZoomed] = useState(false)
  const [overrides, setOverrides] = useState<Map<string, string>>(new Map())
  const [drafts, setDrafts] = useState<Map<string, string>>(new Map())
  const [selected, setSelected] = useState(() => localStorage.getItem('cv.selected'))
  const [theme, setTheme] = useState<Theme>(() => (localStorage.getItem('cv.theme') === 'light' ? 'light' : 'dark'))
  const [query, setQuery] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [contactFilter, setContactFilter] = useState('')
  const [focus, setFocus] = useState<Focus | null>(null)
  const [dragging, setDragging] = useState(false)
  const [confirm, setConfirm] = useState<Confirm | null>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const fail = (e: unknown) => setNotice({ title: 'Something went wrong', body: errText(e), error: true })

  useEffect(() => {
    if (!notice || notice.error) return
    const t = setTimeout(() => setNotice(null), 6000)
    return () => clearTimeout(t)
  }, [notice])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('cv.theme', theme)
  }, [theme])

  const reload = async () => {
    const saved = await db.loadAll()
    byId.current = new Map(saved.messages.map((m) => [m.id, m]))
    setByContact(groupByContact(byId.current.values()))
    setOverrides(saved.overrides)
    setDrafts(saved.drafts)
    return saved.messages.length
  }

  useEffect(() => {
    reload().then(
      () => setBooted(true),
      (e: unknown) => {
        setNotice({ title: 'Couldn’t open saved messages', body: errText(e), error: true })
        setBooted(true)
      },
    )
    // reload only touches refs and state setters, so running it once on mount is correct.
  }, [])

  useEffect(() => {
    if (booted) dismissPreloader()
  }, [booted])

  const [lo, hi] = useMemo(() => rangeBounds(from, to), [from, to])

  const contacts = useMemo(() => {
    const f = contactFilter.trim().toLowerCase()
    const out: Contact[] = []
    for (const [name, all] of byContact) {
      if (f && !name.toLowerCase().includes(f)) continue
      const msgs = inRange(all, lo, hi)
      if (msgs.length) out.push({ name, msgs })
    }
    return out.sort((a, b) => b.msgs[b.msgs.length - 1].ts - a.msgs[a.msgs.length - 1].ts)
  }, [byContact, contactFilter, lo, hi])

  const current = selected !== null && byContact.has(selected) ? selected : (contacts[0]?.name ?? null)
  const thread = useMemo(() => (current ? inRange(byContact.get(current) ?? [], lo, hi) : []), [byContact, current, lo, hi])

  const deferredQuery = useDeferredValue(query.trim())
  const results = useMemo(
    () => (deferredQuery.length >= 2 ? search(contacts, deferredQuery, overrides) : null),
    [contacts, deferredQuery, overrides],
  )

  const select = (name: string) => {
    setSelected(name)
    setFocus(null)
    localStorage.setItem('cv.selected', name)
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        searchRef.current?.focus()
        searchRef.current?.select()
        return
      }
      if (e.key === 'Escape') {
        setQuery('')
        if (document.activeElement === searchRef.current) searchRef.current?.blur()
        return
      }
      const t = e.target
      if (t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
      e.preventDefault()
      const i = contacts.findIndex((c) => c.name === current)
      const next = contacts[Math.max(0, Math.min(contacts.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]
      if (next) {
        setSelected(next.name)
        setFocus(null)
        localStorage.setItem('cv.selected', next.name)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [contacts, current])

  const resetState = () => {
    byId.current = new Map()
    setByContact(new Map())
    setOverrides(new Map())
    setDrafts(new Map())
  }

  /** "merge" adds to what's saved (duplicates collapse onto the same id); "replace" starts from empty. */
  const importFiles = async (files: File[], mode: 'merge' | 'replace' = 'merge') => {
    if (!files.length || progress) return
    const p: Progress = { file: '', lines: 0, skipped: 0 }
    const fresh: Msg[] = []
    let failed = false
    setNotice(null)
    setProgress({ ...p })
    try {
      if (mode === 'replace') {
        await db.clearAll()
        resetState()
      }
      for (const file of files) {
        p.file = file.name
        let batch: Msg[] = []
        const flush = async () => {
          await db.putMessages(batch)
          fresh.push(...batch)
          batch = []
        }
        for await (const lines of lineChunks(file.stream())) {
          for (const line of lines) {
            p.lines++
            const m = parseLine(line, p.lines)
            if (m) batch.push(m)
            else p.skipped++
          }
          if (batch.length >= BATCH) await flush()
          setProgress({ ...p })
        }
        await flush()
      }
    } catch (e) {
      failed = true
      fail(e)
    } finally {
      // Whatever reached IndexedDB before a failure is still shown.
      let added = 0
      for (const m of fresh) {
        if (!byId.current.has(m.id)) added++
        byId.current.set(m.id, m)
      }
      setByContact(groupByContact(byId.current.values()))
      setProgress(null)
      if (!failed) {
        const dupes = fresh.length - added
        setNotice({
          title: mode === 'replace' ? 'Replaced with new files' : 'Import finished',
          body:
            `${plural(added, 'new message')} from ${plural(files.length, 'file')}, sorted by date and time.` +
            (dupes ? ` ${plural(dupes, 'duplicate')} already here.` : '') +
            (p.skipped ? ` ${plural(p.skipped, 'invalid line')} skipped.` : ''),
        })
      }
    }
  }

  const loadExample = async () => {
    try {
      const res = await fetch(EXAMPLE_URL)
      if (!res.ok) throw new Error(`Couldn’t load the example (HTTP ${res.status})`)
      await importFiles([new File([await res.blob()], EXAMPLE_URL.split('/').pop() ?? 'example.jsonl')])
    } catch (e) {
      fail(e)
    }
  }

  const replaceWith = (files: File[]) => {
    if (!byId.current.size) return void importFiles(files, 'replace')
    setConfirm({
      title: 'Replace all conversations?',
      body: `This deletes ${plural(byId.current.size, 'message')}, your edits and drafts from this browser, then imports ${plural(files.length, 'file')}.`,
      action: 'Replace',
      destructive: true,
      onConfirm: () => void importFiles(files, 'replace'),
    })
  }

  const deleteAll = () =>
    setConfirm({
      title: 'Delete all data?',
      body: `This removes ${plural(byId.current.size, 'message')}, your edits and drafts from this browser. Your original files aren’t touched.`,
      action: 'Delete',
      destructive: true,
      onConfirm: () =>
        void db.clearAll().then(() => {
          resetState()
          setNotice({ title: 'All data deleted', body: 'Drop files to start again.' })
        }, fail),
    })

  const refresh = () =>
    void reload().then((n) => setNotice({ title: 'Refreshed', body: `${plural(n, 'message')} loaded from this browser.` }), fail)

  const saveEdit = (m: Msg, text: string) => {
    const value = text === m.text ? null : text
    setOverrides((prev) => {
      const next = new Map(prev)
      if (value === null) next.delete(m.id)
      else next.set(m.id, value)
      return next
    })
    db.setOverride(m.id, value).catch(fail)
  }

  const saveDraft = (name: string, text: string) => {
    setDrafts((prev) => new Map(prev).set(name, text))
    db.setDraft(name, text).catch(fail)
  }

  const exportView = () => {
    if (current) download(`${current}${from || to ? `_${from || 'start'}_${to || 'end'}` : ''}.jsonl`, toJsonl(thread, overrides))
  }

  const exportAll = () =>
    download(`parley-archive-${new Date().toISOString().slice(0, 10)}.jsonl`, toJsonl([...byId.current.values()].sort(byTime), overrides))

  useEffect(() => {
    document.title = progress
      ? `Importing ${progress.lines.toLocaleString()} lines · Parley`
      : current
        ? `${current} · Parley`
        : 'Parley'
  }, [progress, current])

  const onDragOver = (e: DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return
    e.preventDefault()
    setDragging(true)
  }
  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    void importFiles([...e.dataTransfer.files])
  }

  return (
    <div
      className={`${styles.desktop} ${zoomed ? styles.zoomed : ''}`}
      onDragOver={onDragOver}
      onDragLeave={(e) => e.relatedTarget === null && setDragging(false)}
      onDrop={onDrop}
    >
      <div className={styles.window}>
        <aside className={styles.sidebar}>
          <div className={styles.titlebar}>
            <TrafficLights zoomed={zoomed} onZoom={() => setZoomed((z) => !z)} />
            <span className={styles.brand}>
              <img src="/favicon.svg" alt="" width={16} height={16} />
              Parley
            </span>
          </div>
          <div className={styles.searchRow}>
            <SearchField searchRef={searchRef} query={query} onQuery={setQuery} />
          </div>
          <div className={styles.sideBody}>
            {!booted ? null : results ? (
              <SearchResults
                hits={results.hits}
                total={results.total}
                query={deferredQuery}
                overrides={overrides}
                onOpen={(name, id) => {
                  select(name)
                  if (id) setFocus({ id })
                }}
              />
            ) : byContact.size ? (
              <Sidebar contacts={contacts} current={current} overrides={overrides} onSelect={select} />
            ) : (
              <p className={styles.quiet}>No conversations yet</p>
            )}
          </div>
        </aside>
        <section className={styles.content}>
          <Toolbar
            title={current ?? 'Parley'}
            subtitle={current ? `${thread.length.toLocaleString()} ${thread.length === 1 ? 'message' : 'messages'}` : ''}
            from={from}
            to={to}
            onRange={(f, t) => {
              setFrom(f)
              setTo(t)
            }}
            contactFilter={contactFilter}
            onContactFilter={setContactFilter}
            onAddFiles={(files) => void importFiles(files)}
            onReplaceFiles={replaceWith}
            onRefresh={refresh}
            onExportView={current && thread.length ? exportView : null}
            onExportAll={byContact.size ? exportAll : null}
            onDeleteAll={byContact.size ? deleteAll : null}
            theme={theme}
            onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          />
          <div className={styles.contentBody}>
            {!booted ? (
              <p className={styles.quiet}>Opening saved messages…</p>
            ) : byContact.size === 0 ? (
              <DropZone onFiles={(files) => void importFiles(files)} onExample={() => void loadExample()} />
            ) : current ? (
              <Thread
                key={current}
                name={current}
                msgs={thread}
                overrides={overrides}
                draft={drafts.get(current) ?? ''}
                onDraft={(text) => saveDraft(current, text)}
                onEdit={saveEdit}
                focus={focus}
              />
            ) : (
              <p className={styles.quiet}>Select a conversation</p>
            )}
          </div>
          {progress && (
            <>
              <div className={styles.scrim} />
              <div className={styles.sheet} role="status" aria-live="polite">
                <div className={styles.spinner} />
                <div className={styles.sheetTitle}>Importing {progress.file}</div>
                <div className={styles.counter}>{progress.lines.toLocaleString()}</div>
                <div className={styles.unit}>lines read</div>
              </div>
            </>
          )}
        </section>
        {dragging && !progress && (
          <div className={styles.dropTarget}>
            <span className={styles.dropLabel}>Drop to import</span>
          </div>
        )}
      </div>
      {confirm && <ConfirmDialog confirm={confirm} onClose={() => setConfirm(null)} />}
      {notice && (
        <div className={`${styles.notice} ${notice.error ? styles.noticeError : ''}`} role={notice.error ? 'alert' : 'status'}>
          <div className={styles.noticeText}>
            <span className={styles.noticeTitle}>{notice.title}</span>
            <span className={styles.noticeBody}>{notice.body}</span>
          </div>
          <button className={styles.noticeClose} onClick={() => setNotice(null)} aria-label="Dismiss">
            ✕
          </button>
        </div>
      )}
    </div>
  )
}
