import { FeedbackToast, SyncBadge } from './AppChrome'
import { CalendarIcon, FolderIcon, LogoutIcon, WalletIcon } from './Icons'
import type { AppFeedback, SyncStatus } from './types'

const currency = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' })

interface Props {
  balance: number
  todayStatus: string
  syncStatus: SyncStatus
  feedback: AppFeedback | null
  onOpen: (area: 'economy' | 'calendar' | 'projects') => void
  onLogout: () => void
}

export default function HomeScreen({ balance, todayStatus, syncStatus, feedback, onOpen, onLogout }: Props) {
  return (
    <div className="app-page">
      <header className="app-header">
        <div className="header-inner">
          <span className="brand"><span className="brand-mark">K</span><span>Koru</span></span>
          <div className="header-actions">
            <SyncBadge status={syncStatus} />
            <button type="button" className="secondary-button logout-button" onClick={onLogout}>
              <LogoutIcon /> <span>Cerrar sesión</span>
            </button>
          </div>
        </div>
      </header>
      <FeedbackToast feedback={feedback} />
      <main className="home-screen">
        <h1>¿Qué quieres ver?</h1>
        <div className="home-cards">
          <button type="button" className="home-card" onClick={() => onOpen('economy')}>
            <span className="home-card-icon" aria-hidden="true"><WalletIcon /></span>
            <span className="home-card-title">Economía</span>
            <span className="home-card-detail">Disponible {currency.format(balance)}</span>
          </button>
          <button type="button" className="home-card" onClick={() => onOpen('calendar')}>
            <span className="home-card-icon" aria-hidden="true"><CalendarIcon /></span>
            <span className="home-card-title">Kalendario</span>
            <span className="home-card-detail">Hoy: {todayStatus}</span>
          </button>
          <button type="button" className="home-card" onClick={() => onOpen('projects')}>
            <span className="home-card-icon" aria-hidden="true"><FolderIcon /></span>
            <span className="home-card-title">Proyektos</span>
            <span className="home-card-detail">Sólo en tu ordenador</span>
          </button>
        </div>
      </main>
    </div>
  )
}
