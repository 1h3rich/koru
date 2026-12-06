import { useState } from 'react'
import { dayStatusText, formatDayLabel, formatHours, monthRange, summarize, summaryText, weekRange } from './calendar'
import type { CalendarDay } from './types'
import { ChevronLeftIcon } from './Icons'

interface Props {
  days: CalendarDay[]
  today: string
  onBack: () => void
}

type Period = 'week' | 'month' | 'range'

const lowerFirst = (text: string) => text.charAt(0).toLowerCase() + text.slice(1)

export default function CalendarSummaryView({ days, today, onBack }: Props) {
  const [period, setPeriod] = useState<Period>('week')
  const [week, setWeek] = useState(today)
  const [month, setMonth] = useState(today.slice(0, 7))
  const [range, setRange] = useState(() => monthRange(today.slice(0, 7)))
  const [copied, setCopied] = useState('')

  const { from, to } = period === 'week' ? weekRange(week) : period === 'month' ? monthRange(month) : range
  const valid = Boolean(from && to && from <= to)
  const summary = valid ? summarize(days, from, to) : null

  const extras = summary ? [
    ...(summary.averageHours !== null ? [{ label: 'Media por día trabajado', value: formatHours(Math.round(summary.averageHours * 100) / 100) }] : []),
    ...(summary.workDaysWithoutHours > 0 ? [{ label: 'Días de trabajo sin horas', value: String(summary.workDaysWithoutHours) }] : []),
  ] : []

  async function copy() {
    if (!summary) return
    try {
      await navigator.clipboard.writeText(summaryText(summary))
      setCopied('Resumen copiado')
    } catch {
      setCopied('No se pudo copiar. Selecciona el texto a mano.')
    }
  }

  return (
    <section aria-labelledby="summary-title">
      <button type="button" className="calendar-back" onClick={onBack}><ChevronLeftIcon /> Próximos días</button>
      <h1 id="summary-title" className="calendar-title">Resumen</h1>
      <div className="calendar-sheet calendar-bulk">
        <div className="field">
          <label htmlFor="summary-period">Periodo</label>
          <select id="summary-period" aria-label="Periodo" value={period} onChange={(event) => { setPeriod(event.target.value as Period); setCopied('') }}>
            <option value="week">Semana</option>
            <option value="month">Mes</option>
            <option value="range">Rango</option>
          </select>
        </div>
        {period === 'week' && (
          <div className="field">
            <label htmlFor="summary-week">Un día de la semana</label>
            <input id="summary-week" type="date" value={week} onChange={(event) => event.target.value && setWeek(event.target.value)} />
          </div>
        )}
        {period === 'month' && (
          <div className="field">
            <label htmlFor="summary-month">Mes</label>
            <input id="summary-month" type="month" value={month} onChange={(event) => event.target.value && setMonth(event.target.value)} />
          </div>
        )}
        {period === 'range' && (
          <div className="calendar-hours">
            <div className="field">
              <label htmlFor="summary-from">Desde</label>
              <input id="summary-from" type="date" value={range.from} onChange={(event) => setRange({ ...range, from: event.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="summary-to">Hasta</label>
              <input id="summary-to" type="date" value={range.to} onChange={(event) => setRange({ ...range, to: event.target.value })} />
            </div>
          </div>
        )}
      </div>

      {!summary ? (
        <p className="calendar-error" role="alert">Elige un rango válido: «Desde» no puede ser posterior a «Hasta».</p>
      ) : (
        <article className="calendar-summary" aria-labelledby="summary-range">
          <h2 id="summary-range">Del {lowerFirst(formatDayLabel(summary.from))} al {lowerFirst(formatDayLabel(summary.to))}</h2>
          <dl className="calendar-totals">
            <div><dt>Días trabajados</dt><dd>{summary.workedDays}</dd></div>
            <div><dt>Festivos</dt><dd>{summary.holidays}</dd></div>
            <div><dt>Vacaciones</dt><dd>{summary.vacationDays}</dd></div>
            <div><dt>Horas centro</dt><dd>{formatHours(summary.centerHours)}</dd></div>
            <div><dt>Horas empresa</dt><dd>{formatHours(summary.companyHours)}</dd></div>
            <div><dt>Horas totales</dt><dd>{formatHours(summary.totalHours)}</dd></div>
            {extras.map((extra) => <div key={extra.label} className={extras.length === 1 ? 'wide' : undefined}><dt>{extra.label}</dt><dd>{extra.value}</dd></div>)}
          </dl>
          <div className="calendar-copy">
            <button type="button" className="primary-button" onClick={copy}>Copiar resumen</button>
            <span role="status" aria-live="polite">{copied}</span>
          </div>
          <h3>Día a día</h3>
          {summary.entries.length === 0 ? <p>No hay nada apuntado en este periodo.</p> : (
            <ol className="summary-days">
              {summary.entries.map((day) => (
                <li key={day.date}>
                  <h4>{formatDayLabel(day.date)}</h4>
                  <p className={`summary-status ${day.kind ?? ''}`}>{dayStatusText(day, day.date)}</p>
                  {day.workLog.trim() && <p><strong>Qué hice:</strong> {day.workLog}</p>}
                  {day.notes.trim() && <p className="secondary"><strong>Notas:</strong> {day.notes}</p>}
                  {day.tasks.length > 0 && (
                    <ul className="secondary summary-tasks">
                      {day.tasks.map((task) => <li key={task.id}>{task.done ? '✓' : '○'} {task.text}{task.done ? ' (hecha)' : ''}</li>)}
                    </ul>
                  )}
                </li>
              ))}
            </ol>
          )}
        </article>
      )}
    </section>
  )
}
