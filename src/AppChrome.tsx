import { CheckIcon } from './Icons'
import type { AppFeedback, SyncStatus } from './types'

function syncStatusText(status: SyncStatus): string {
  if (status === 'syncing') return 'Sincronizando…'
  if (status === 'storage-error') return 'Sin guardar · falta espacio'
  if (status === 'offline') return 'Sin conexión · guardado local'
  return 'Sincronizado y cifrado'
}

export function SyncBadge({ status }: { status: SyncStatus }) {
  return <span className={`local-status ${status}`}><span /> {syncStatusText(status)}</span>
}

export function FeedbackToast({ feedback }: { feedback: AppFeedback | null }) {
  if (!feedback) return null
  return (
    <div key={`${feedback.id}-${feedback.tone}`} className={`feedback-toast ${feedback.tone}`} role="status" aria-live="polite">
      <span className="feedback-mark" aria-hidden="true">{feedback.tone === 'success' ? <CheckIcon /> : feedback.tone === 'warning' ? '!' : <i />}</span>
      <span>{feedback.message}</span>
    </div>
  )
}
