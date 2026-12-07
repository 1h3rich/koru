import { useState, type ChangeEvent, type FormEvent } from 'react'
import { FeedbackToast, SyncBadge } from './AppChrome'
import CalendarBulkEdit from './CalendarBulkEdit'
import CalendarDaySheet from './CalendarDaySheet'
import CalendarSummaryView from './CalendarSummaryView'
import { addDays, dayVerdict, formatDayLabel, formatHours, hasContent, hoursInputText, importCalendarDays, monthRange, parseHoursInput, summarize, upcomingDays, validCalendarSettings } from './calendar'
import { ChevronLeftIcon, ChevronRightIcon, HomeIcon } from './Icons'
import type { AppFeedback, CalendarDay, CalendarDayKind, CalendarSettings, SyncStatus } from './types'

interface Props {
  days: CalendarDay[]
  settings: CalendarSettings
  today: string
  syncStatus: SyncStatus
  feedback: AppFeedback | null
  onSave: (days: CalendarDay[], settings: CalendarSettings, message: string) => boolean
  onHome: () => void
}

type View = 'upcoming' | 'month' | 'bulk' | 'summary'

const kindNames: Record<CalendarDayKind, string> = { work: 'trabajo', holiday: 'festivo', vacation: 'vacaciones' }
const kindInitials: Record<CalendarDayKind, string> = { work: 'T', holiday: 'F', vacation: 'V' }
const weekdayHeaders = ['L', 'M', 'X', 'J', 'V', 'S', 'D']
const weekdayShort = new Intl.DateTimeFormat('es-ES', { weekday: 'short', timeZone: 'UTC' })
const monthTitle = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric', timeZone: 'UTC' })

function relativeName(date: string, today: string): string | null {
  if (date === today) return 'Hoy'
  if (date === addDays(today, 1)) return 'Mañana'
  return null
}

function cellLabel(date: string, day: CalendarDay | undefined): string {
  const parts = [formatDayLabel(date)]
  if (day?.kind) parts.push(kindNames[day.kind])
  if (day?.kind === 'work') {
    if (day.centerHours) parts.push(`centro ${formatHours(day.centerHours)}`)
    if (day.companyHours) parts.push(`empresa ${formatHours(day.companyHours)}`)
  }
  if (hasContent(day ?? null)) parts.push('con registro')
  return parts.join(', ')
}

export default function CalendarView({ days, settings, today, syncStatus, feedback, onSave, onHome }: Props) {
  const [view, setView] = useState<View>('upcoming')
  const [month, setMonth] = useState(today.slice(0, 7))
  const [openDate, setOpenDate] = useState<string | null>(null)

  const saveDays = (nextDays: CalendarDay[], message: string) => onSave(nextDays, settings, message)

  return (
    <div className="app-page">
      <header className="app-header">
        <div className="header-inner">
          <span className="brand"><span className="brand-mark">K</span><span>Kalendario</span></span>
          <div className="header-actions">
            <SyncBadge status={syncStatus} />
            <button type="button" className="secondary-button home-button" onClick={onHome} aria-label="Inicio">
              <HomeIcon /> <span>Inicio</span>
            </button>
          </div>
        </div>
      </header>
      <FeedbackToast feedback={feedback} />

      <main className="calendar-page">
        {openDate ? (
          <CalendarDaySheet
            date={openDate}
            days={days}
            settings={settings}
            onSave={saveDays}
            onNavigate={(date) => {
              setOpenDate(date)
              setMonth(date.slice(0, 7))
            }}
            onClose={() => setOpenDate(null)}
          />
        ) : view === 'bulk' ? (
          <CalendarBulkEdit days={days} settings={settings} today={today} onSave={saveDays} onBack={() => setView('upcoming')} />
        ) : view === 'summary' ? (
          <CalendarSummaryView days={days} today={today} onBack={() => setView('upcoming')} />
        ) : view === 'month' ? (
          <MonthView days={days} month={month} today={today} onMonthChange={setMonth} onOpen={setOpenDate} onBack={() => setView('upcoming')} />
        ) : (
          <UpcomingView days={days} today={today} settings={settings} onOpen={setOpenDate} onView={setView} onSaveDays={saveDays} onSaveSettings={(next) => onSave(days, next, 'Jornada por defecto guardada')} />
        )}
      </main>
    </div>
  )
}

function UpcomingView({ days, today, settings, onOpen, onView, onSaveDays, onSaveSettings }: {
  days: CalendarDay[]
  today: string
  settings: CalendarSettings
  onOpen: (date: string) => void
  onView: (view: View) => void
  onSaveDays: (days: CalendarDay[], message: string) => boolean
  onSaveSettings: (settings: CalendarSettings) => boolean
}) {
  return (
    <section aria-labelledby="upcoming-title">
      <h1 id="upcoming-title" className="calendar-title">Próximos días</h1>
      <ol className="upcoming-list" role="list">
        {upcomingDays(days, today, 5).map(({ date, day }) => {
          const relative = relativeName(date, today)
          const { working, verdict, detail } = dayVerdict(day, date)
          const tone = day?.kind ?? (working === false ? 'weekend' : 'none')
          const label = `${formatDayLabel(date)}${relative ? `, ${relative.toLowerCase()}` : ''}: ${verdict}, ${detail}${hasContent(day) ? ', con notas o registro' : ''}`
          return (
            <li key={date}>
              <button type="button" className={`upcoming-day ${tone} ${date === today ? 'today' : ''}`} aria-label={label} onClick={() => onOpen(date)}>
                <span className="upcoming-chip" aria-hidden="true">
                  <span>{weekdayShort.format(new Date(`${date}T00:00:00Z`)).replace('.', '')}</span>
                  <strong>{Number(date.slice(8))}</strong>
                </span>
                <span className="upcoming-body">
                  <span className="upcoming-line">
                    <span className="upcoming-verdict">{verdict}</span>
                    {relative && <span className="upcoming-tag" aria-hidden="true">{relative}</span>}
                  </span>
                  <span className="upcoming-detail">{detail}</span>
                </span>
                {hasContent(day) && <span className="content-dot" aria-hidden="true" />}
              </button>
            </li>
          )
        })}
      </ol>
      <div className="calendar-actions">
        <button type="button" className="secondary-button" onClick={() => onView('month')}>Mes</button>
        <button type="button" className="secondary-button" onClick={() => onView('bulk')}>Varios días</button>
        <button type="button" className="secondary-button" onClick={() => onView('summary')}>Resumen</button>
      </div>
      <div className="calendar-panels">
        <DefaultHoursSettings settings={settings} onSave={onSaveSettings} />
        <ImportDays days={days} onSave={onSaveDays} />
      </div>
    </section>
  )
}

function DefaultHoursSettings({ settings, onSave }: { settings: CalendarSettings, onSave: (settings: CalendarSettings) => boolean }) {
  const [center, setCenter] = useState(hoursInputText(settings.defaultCenterHours))
  const [company, setCompany] = useState(hoursInputText(settings.defaultCompanyHours))
  const [error, setError] = useState('')

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const next = { defaultCenterHours: parseHoursInput(center) ?? 0, defaultCompanyHours: parseHoursInput(company) ?? 0, updatedAt: Math.max(Date.now(), settings.updatedAt + 1) }
    if (!validCalendarSettings(next)) {
      setError('Usa horas de 0 a 24 en cuartos de hora, y que juntas no pasen de 24.')
      return
    }
    setError('')
    onSave(next)
  }

  return (
    <details className="calendar-settings">
      <summary><span>Jornada por defecto</span> <span className="calendar-settings-value">{[settings.defaultCenterHours ? `Centro ${formatHours(settings.defaultCenterHours)}` : '', settings.defaultCompanyHours ? `Empresa ${formatHours(settings.defaultCompanyHours)}` : ''].filter(Boolean).join(' + ') || '0 h'}</span></summary>
      <form onSubmit={submit}>
        <p>Se aplica al marcar un día como Trabajo.</p>
        <div className="calendar-hours">
          <div className="field">
            <label htmlFor="default-center-hours">Horas centro</label>
            <input id="default-center-hours" aria-label="Horas centro por defecto" inputMode="decimal" value={center} onChange={(event) => setCenter(event.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="default-company-hours">Horas empresa</label>
            <input id="default-company-hours" aria-label="Horas empresa por defecto" inputMode="decimal" value={company} onChange={(event) => setCompany(event.target.value)} />
          </div>
        </div>
        {error && <p className="calendar-error" role="alert">{error}</p>}
        <button type="submit" className="secondary-button">Guardar jornada</button>
      </form>
    </details>
  )
}

function ImportDays({ days, onSave }: { days: CalendarDay[], onSave: (days: CalendarDay[], message: string) => boolean }) {
  const [message, setMessage] = useState('')
  const [failed, setFailed] = useState(false)

  async function pick(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    let result: ReturnType<typeof importCalendarDays>
    try {
      result = importCalendarDays(days, JSON.parse(await file.text()))
    } catch {
      result = null
    }
    if (!result) {
      setFailed(true)
      setMessage('Ese archivo no tiene días de Kalendario válidos.')
      return
    }
    const changed = result.added + result.updated
    setFailed(false)
    if (changed === 0) {
      setMessage('Todos esos días ya estaban en Kalendario.')
      return
    }
    const text = `${changed} ${changed === 1 ? 'día importado' : 'días importados'}`
    if (onSave(result.days, text)) setMessage(`${text}. Los días que ya tenías se han mantenido.`)
  }

  return (
    <details className="calendar-settings">
      <summary><span>Importar días</span> <span className="calendar-settings-value">Desde un archivo .json</span></summary>
      <div className="calendar-import">
        <p>Añade los días de un horario o de una copia de Koru. Solo toca Kalendario y no cambia los días que ya tienes.</p>
        <input id="calendar-import-file" className="visually-hidden" type="file" accept="application/json,.json" onChange={pick} />
        <label htmlFor="calendar-import-file" className="secondary-button">Elegir archivo</label>
        {message && <p className={failed ? 'calendar-error' : undefined} role={failed ? 'alert' : 'status'}>{message}</p>}
      </div>
    </details>
  )
}

function MonthView({ days, month, today, onMonthChange, onOpen, onBack }: {
  days: CalendarDay[]
  month: string
  today: string
  onMonthChange: (month: string) => void
  onOpen: (date: string) => void
  onBack: () => void
}) {
  const { from, to } = monthRange(month)
  const byDate = new Map(days.map((day) => [day.date, day]))
  const leading = (new Date(`${from}T00:00:00Z`).getUTCDay() + 6) % 7
  const dates: string[] = []
  for (let date = from; date <= to; date = addDays(date, 1)) dates.push(date)
  const summary = summarize(days, from, to)
  const title = monthTitle.format(new Date(`${from}T00:00:00Z`))

  return (
    <section aria-labelledby="month-title">
      <button type="button" className="calendar-back" onClick={onBack}><ChevronLeftIcon /> Próximos días</button>
      <div className="calendar-month-bar">
        <button type="button" className="secondary-button icon-only" aria-label="Mes anterior" onClick={() => onMonthChange(addDays(from, -1).slice(0, 7))}><ChevronLeftIcon /></button>
        <h1 id="month-title" className="calendar-title">{title.charAt(0).toUpperCase() + title.slice(1)}</h1>
        <button type="button" className="secondary-button icon-only" aria-label="Mes siguiente" onClick={() => onMonthChange(addDays(to, 1).slice(0, 7))}><ChevronRightIcon /></button>
      </div>
      <div className="month-grid">
        <div className="month-grid-row" aria-hidden="true">
          {weekdayHeaders.map((name) => <span key={name} className="month-grid-header">{name}</span>)}
        </div>
        <div className="month-grid-days">
          {Array.from({ length: leading }, (_, index) => <span key={`blank-${index}`} aria-hidden="true" />)}
          {dates.map((date) => {
            const day = byDate.get(date)
            const hours = day?.kind === 'work' ? (day.centerHours ?? 0) + (day.companyHours ?? 0) : 0
            return (
              <button key={date} type="button" className={`month-cell ${day?.kind ?? ''} ${date === today ? 'today' : ''}`} aria-label={cellLabel(date, day)} onClick={() => onOpen(date)}>
                <span className="month-cell-number">{Number(date.slice(8))}</span>
                {day?.kind && <span className="month-cell-kind" aria-hidden="true">{kindInitials[day.kind]}</span>}
                {hours > 0 && <span className="month-cell-hours" aria-hidden="true">{formatHours(hours)}</span>}
                {hasContent(day ?? null) && <span className="content-dot" aria-hidden="true" />}
              </button>
            )
          })}
        </div>
      </div>
      <dl className="calendar-totals">
        <div><dt>Días trabajados</dt><dd>{summary.workedDays}</dd></div>
        <div><dt>Festivos</dt><dd>{summary.holidays}</dd></div>
        <div><dt>Vacaciones</dt><dd>{summary.vacationDays}</dd></div>
        <div><dt>Horas centro</dt><dd>{formatHours(summary.centerHours)}</dd></div>
        <div><dt>Horas empresa</dt><dd>{formatHours(summary.companyHours)}</dd></div>
        <div><dt>Horas totales</dt><dd>{formatHours(summary.totalHours)}</dd></div>
      </dl>
    </section>
  )
}
