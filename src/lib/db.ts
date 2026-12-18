import { hashKey, parseAt } from './parse.ts'
import type { Msg } from './types.ts'

const MESSAGES = 'messages'
const OVERRIDES = 'overrides'
const DRAFTS = 'drafts'

let dbPromise: Promise<IDBDatabase> | null = null

/** v1 keyed messages on the raw `at` text and had no `seq`; re-key them so mixed spellings dedupe, carrying edits along. */
function migrateToV2(tx: IDBTransaction) {
  const messages = tx.objectStore(MESSAGES)
  const overrides = tx.objectStore(OVERRIDES)
  const cursorReq = messages.openCursor()
  cursorReq.onsuccess = () => {
    const cursor = cursorReq.result
    if (!cursor) return
    const old = cursor.value as Omit<Msg, 'seq'> & { seq?: number }
    const ts = parseAt(old.at) ?? old.ts
    const id = hashKey(old.name, ts, old.text)
    if (id !== old.id || old.seq === undefined) {
      if (id !== old.id) {
        cursor.delete()
        const ov = overrides.get(old.id)
        ov.onsuccess = () => {
          const found = ov.result as KV | undefined
          if (!found) return
          overrides.delete(old.id)
          overrides.put({ id, text: found.text } satisfies KV)
        }
      }
      messages.put({ ...old, id, ts, seq: old.seq ?? 0 } satisfies Msg)
    }
    cursor.continue()
  }
}

function open(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const r = indexedDB.open('chats-viewer', 2)
    r.onupgradeneeded = (e) => {
      const db = r.result
      if (e.oldVersion < 1) {
        db.createObjectStore(MESSAGES, { keyPath: 'id' })
        db.createObjectStore(OVERRIDES, { keyPath: 'id' })
        db.createObjectStore(DRAFTS, { keyPath: 'name' })
      } else if (e.oldVersion < 2 && r.transaction) {
        migrateToV2(r.transaction)
      }
    }
    r.onsuccess = () => {
      // Let a newer version in another tab upgrade instead of being blocked by this one.
      r.result.onversionchange = () => r.result.close()
      resolve(r.result)
    }
    r.onblocked = () => reject(new Error('Close other tabs of this app so saved messages can be upgraded, then reload.'))
    r.onerror = () => reject(r.error ?? new Error('IndexedDB open failed'))
  })
  return dbPromise
}

function req<T>(r: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error ?? new Error('IndexedDB request failed'))
  })
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'))
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'))
  })
}

type KV = { id: string; text: string }
type Draft = { name: string; text: string }

export async function loadAll() {
  const db = await open()
  const tx = db.transaction([MESSAGES, OVERRIDES, DRAFTS], 'readonly')
  const [messages, overrides, drafts] = await Promise.all([
    req(tx.objectStore(MESSAGES).getAll() as IDBRequest<Msg[]>),
    req(tx.objectStore(OVERRIDES).getAll() as IDBRequest<KV[]>),
    req(tx.objectStore(DRAFTS).getAll() as IDBRequest<Draft[]>),
  ])
  return {
    messages,
    overrides: new Map(overrides.map((o) => [o.id, o.text])),
    drafts: new Map(drafts.map((d) => [d.name, d.text])),
  }
}

/** put() is keyed by the content hash, so re-importing a file overwrites instead of duplicating. */
export async function putMessages(msgs: readonly Msg[]): Promise<void> {
  const db = await open()
  const tx = db.transaction(MESSAGES, 'readwrite')
  const store = tx.objectStore(MESSAGES)
  for (const m of msgs) store.put(m)
  await done(tx)
}

export async function setOverride(id: string, text: string | null): Promise<void> {
  const db = await open()
  const tx = db.transaction(OVERRIDES, 'readwrite')
  if (text === null) tx.objectStore(OVERRIDES).delete(id)
  else tx.objectStore(OVERRIDES).put({ id, text } satisfies KV)
  await done(tx)
}

export async function setDraft(name: string, text: string): Promise<void> {
  const db = await open()
  const tx = db.transaction(DRAFTS, 'readwrite')
  if (text === '') tx.objectStore(DRAFTS).delete(name)
  else tx.objectStore(DRAFTS).put({ name, text } satisfies Draft)
  await done(tx)
}

export async function clearAll(): Promise<void> {
  const db = await open()
  const tx = db.transaction([MESSAGES, OVERRIDES, DRAFTS], 'readwrite')
  for (const name of [MESSAGES, OVERRIDES, DRAFTS]) tx.objectStore(name).clear()
  await done(tx)
}
