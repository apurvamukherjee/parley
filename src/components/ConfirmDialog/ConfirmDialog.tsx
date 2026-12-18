import { useEffect, useRef } from 'react'
import styles from './ConfirmDialog.module.css'

export type Confirm = {
  title: string
  body: string
  action: string
  destructive?: boolean
  onConfirm: () => void
}

export function ConfirmDialog({ confirm, onClose }: { confirm: Confirm; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
  }, [])

  return (
    <dialog ref={ref} className={styles.dialog} onClose={onClose} aria-labelledby="confirm-title">
      <img className={styles.icon} src="/favicon.svg" alt="" width={56} height={56} />
      <h2 id="confirm-title" className={styles.title}>
        {confirm.title}
      </h2>
      <p className={styles.body}>{confirm.body}</p>
      <div className={styles.actions}>
        {/* Cancel takes focus, so Return never confirms a destructive action by accident. */}
        <button className={styles.button} autoFocus onClick={() => ref.current?.close()}>
          Cancel
        </button>
        <button
          className={`${styles.button} ${confirm.destructive ? styles.destructive : styles.primary}`}
          onClick={() => {
            confirm.onConfirm()
            ref.current?.close()
          }}
        >
          {confirm.action}
        </button>
      </div>
    </dialog>
  )
}
