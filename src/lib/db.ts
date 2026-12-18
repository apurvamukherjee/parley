import type { Msg } from './types.ts'

const MESSAGES = 'messages'
const OVERRIDES = 'overrides'
const DRAFTS = 'drafts'

let dbPromise: Promise<IDBDatabase> | null = null

function open(): Promise<IDBDatabase> {
  dbPromise ??= new Promise((resolve, reject) => {
    const r = indexedDB.open('chats-viewer', 1)
    r.onupgradeneeded = () => {
      r.result.createObjectStore(MESSAGES, { keyPath: 'id' })
      r.result.createObjectStore(OVERRIDES, { keyPath: 'id' })
      r.result.createObjectStore(DRAFTS, { keyPath: 'name' })
    }
    r.onsuccess = () => resolve(r.result)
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
