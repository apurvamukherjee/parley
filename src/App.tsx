import { useDeferredValue, useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import styles from './App.module.css'
import { DropZone } from './components/DropZone/DropZone'
import { SearchResults } from './components/SearchResults/SearchResults'
import { Sidebar, type Contact } from './components/Sidebar/Sidebar'
import { Thread, type Focus } from './components/Thread/Thread'
import { SearchField, Toolbar, TrafficLights } from './components/Toolbar/Toolbar'
import * as db from './lib/db.ts'
import { rangeBounds } from './lib/format.ts'
import { lineChunks, parseLine, toJsonl } from './lib/parse.ts'
import { groupByContact, inRange } from './lib/rows.ts'
import { search } from './lib/search.ts'
import type { Msg } from './lib/types.ts'

type Progress = { file: string; lines: number; skipped: number }
type Theme = 'dark' | 'light'
type Notice = { title: string; body: string; error?: boolean }

const BATCH = 2000
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e))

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

  useEffect(() => {
    db.loadAll().then(
      (saved) => {
        for (const m of saved.messages) byId.current.set(m.id, m)
        setByContact(groupByContact(byId.current.values()))
        setOverrides(saved.overrides)
        setDrafts(saved.drafts)
        setBooted(true)
      },
      (e: unknown) => {
        setNotice({ title: 'Couldn’t open saved messages', body: errText(e), error: true })
        setBooted(true)
      },
    )
  }, [])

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

  const importFiles = async (files: File[]) => {
    if (!files.length || progress) return
    const p: Progress = { file: '', lines: 0, skipped: 0 }
    const fresh: Msg[] = []
    setNotice(null)
    setProgress({ ...p })
    try {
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
            const m = parseLine(line)
            if (m) batch.push(m)
            else p.skipped++
          }
          if (batch.length >= BATCH) await flush()
          setProgress({ ...p })
        }
        await flush()
      }
      setNotice({
        title: 'Import finished',
        body:
          `${p.lines.toLocaleString()} lines from ${files.length} ${files.length === 1 ? 'file' : 'files'}` +
          (p.skipped ? `. ${p.skipped.toLocaleString()} invalid lines were skipped.` : '.'),
      })
    } catch (e) {
      fail(e)
    } finally {
      // Whatever reached IndexedDB before a failure is still shown.
      for (const m of fresh) byId.current.set(m.id, m)
      setByContact(groupByContact(byId.current.values()))
      setProgress(null)
    }
  }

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
    if (!current) return
    const url = URL.createObjectURL(new Blob([toJsonl(thread, overrides)], { type: 'application/x-ndjson' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${current.replace(/[\\/:*?"<>|]/g, '_')}${from || to ? `_${from || 'start'}_${to || 'end'}` : ''}.jsonl`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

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
            title={current ?? 'Chats'}
            subtitle={current ? `${thread.length.toLocaleString()} ${thread.length === 1 ? 'message' : 'messages'}` : ''}
            from={from}
            to={to}
            onRange={(f, t) => {
              setFrom(f)
              setTo(t)
            }}
            contactFilter={contactFilter}
            onContactFilter={setContactFilter}
            onImport={(files) => void importFiles(files)}
            onExport={current && thread.length ? exportView : null}
            theme={theme}
            onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
          />
          <div className={styles.contentBody}>
            {!booted ? (
              <p className={styles.quiet}>Opening saved messages…</p>
            ) : byContact.size === 0 ? (
              <DropZone onFiles={(files) => void importFiles(files)} />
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
