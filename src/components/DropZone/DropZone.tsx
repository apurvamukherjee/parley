import { useRef } from 'react'
import styles from './DropZone.module.css'
import { FILE_ACCEPT } from '../../lib/accept.ts'

export function DropZone({ onFiles, onExample }: { onFiles: (files: File[]) => void; onExample: () => void }) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <div className={styles.wrap}>
      <div className={styles.zone}>
        <img className={styles.logo} src="/favicon.svg" alt="" width={64} height={64} />
        <p className={styles.title}>Drop chat exports here</p>
        <p className={styles.sub}>
          .jsonl files with one message per line: <code>{'{ name, mine, at, text }'}</code>. They’re read on this device and never uploaded.
        </p>
        <button className={styles.button} onClick={() => ref.current?.click()}>
          Choose Files…
        </button>
        <button className={styles.link} onClick={onExample}>
          or try an example
        </button>
        <input
          ref={ref}
          type="file"
          multiple
          accept={FILE_ACCEPT}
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
