import { useRef } from 'react'
import styles from './DropZone.module.css'

export function DropZone({ onFiles }: { onFiles: (files: File[]) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <div className={styles.wrap}>
      <div className={styles.zone}>
        <p className={styles.title}>Drop .jsonl chat exports here</p>
        <p className={styles.sub}>
          One JSON object per line: <code>{'{ name, mine, at, text }'}</code>. Files stay on this device.
        </p>
        <button className={styles.button} onClick={() => ref.current?.click()}>
          Choose files…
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
