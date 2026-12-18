import { useRef } from 'react'
import styles from './DropZone.module.css'

export function DropZone({ onFiles }: { onFiles: (files: File[]) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <div className={styles.wrap}>
      <div className={styles.zone}>
        <svg className={styles.icon} viewBox="0 0 48 48" width="44" height="44" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 28 12 10a3 3 0 0 1 2.8-2h18.4a3 3 0 0 1 2.8 2l6 18v8a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4v-8Z" />
          <path d="M6 28h10l3 5h10l3-5h10M24 13v11m-4.5-4.5L24 24l4.5-4.5" />
        </svg>
        <p className={styles.title}>Drop chat exports here</p>
        <p className={styles.sub}>
          .jsonl files with one message per line: <code>{'{ name, mine, at, text }'}</code>. They’re read on this device and never uploaded.
        </p>
        <button className={styles.button} onClick={() => ref.current?.click()}>
          Choose Files…
        </button>
        <input
          ref={ref}
          type="file"
          multiple
          accept=".jsonl,.ndjson,.json,.txt"
          hidden
          onChange={(e) => {
            onFiles([...(e.currentTarget.files ?? [])])
            e.currentTarget.value = ''
          }}
        />
      </div>
    </div>
  )
}
