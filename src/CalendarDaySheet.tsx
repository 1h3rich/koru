import { useState, type FormEvent } from 'react'
import { addDays, emptyDay, formatDayLabel, hoursInputText, parseHoursInput, upsertDay, validCalendarDay, withKind } from './calendar'
import { ChevronLeftIcon, ChevronRightIcon, TrashIcon } from './Icons'
import type { CalendarDay, CalendarDayKind, CalendarSettings } from './types'

interface Props {
  date: string
  days: CalendarDay[]
  settings: CalendarSettings
  onSave: (days: CalendarDay[], message: string) => boolean
  onNavigate: (date: string) => void
  onClose: () => void
}

const kindOptions: { value: CalendarDayKind | null, label: string }[] = [
  { value: null, label: 'Sin marcar' },
  { value: 'work', label: 'Trabajo' },
  { value: 'holiday', label: 'Festivo' },
  { value: 'vacation', label: 'Vacaciones' },
]

interface Draft {
  day: CalendarDay
  centerText: string
  companyText: string
}

function draftFor(date: string, days: CalendarDay[]): Draft {
  const day = days.find((item) => item.date === date) ?? emptyDay(date, Date.now())
  return { day, centerText: hoursInputText(day.centerHours), companyText: hoursInputText(day.companyHours) }
}

export default function CalendarDaySheet({ date, days, settings, onSave, onNavigate, onClose }: Props) {
  const [draft, setDraft] = useState<Draft>(() => draftFor(date, days))
  const [source, setSource] = useState(date)
  const [newTask, setNewTask] = useState('')
  const [error, setError] = useState('')

  // Reload the form when another day is opened.
  if (source !== date) {
    setSource(date)
    setDraft(draftFor(date, days))
    setNewTask('')
    setError('')
  }

  const { day } = draft
  const isWork = day.kind === 'work'

  function update(changes: Partial<CalendarDay>) {
    setDraft((current) => ({ ...current, day: { ...current.day, ...changes } }))
  }

  function changeKind(kind: CalendarDayKind | null) {
    const next = withKind(day, kind, settings)
    setDraft({ day: next, centerText: hoursInputText(next.centerHours), companyText: hoursInputText(next.companyHours) })
  }

  /** Returns false when the hours are invalid; true when saved or nothing changed. */
  function persist(): boolean {
    const centerHours = isWork ? parseHoursInput(draft.centerText) : null
    const companyHours = isWork ? parseHoursInput(draft.companyText) : null
    const candidate: CalendarDay = { ...day, centerHours, companyHours, tasks: day.tasks.filter((task) => task.text.trim()) }
    if (!validCalendarDay(candidate)) {
      setError('Revisa las horas: de 0 a 24, en cuartos de hora (por ejemplo 7,5 o 6,25), y que juntas no pasen de 24.')
      return false
    }
    setError('')
    const original = days.find((item) => item.date === date) ?? emptyDay(date, candidate.createdAt)
    if (JSON.stringify({ ...candidate, updatedAt: 0 }) === JSON.stringify({ ...original, updatedAt: 0 })) return true
    return onSave(upsertDay(days, { ...candidate, updatedAt: Date.now() }), `${formatDayLabel(date)} guardado`)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (persist()) onClose()
  }

  function go(offset: number) {
    if (persist()) onNavigate(addDays(date, offset))
  }

  function addTask() {
    const text = newTask.trim()
    if (!text) return
    update({ tasks: [...day.tasks, { id: crypto.randomUUID(), text, done: false }] })
    setNewTask('')
  }

  return (
    <form className="calendar-sheet panel" onSubmit={submit} aria-labelledby="calendar-sheet-title">
      <div className="calendar-sheet-nav">
        <button type="button" className="secondary-button icon-only" onClick={() => go(-1)} aria-label="Día anterior"><ChevronLeftIcon /></button>
        <h2 id="calendar-sheet-title" aria-label={formatDayLabel(date)}>
          <span>{formatDayLabel(date).split(' ')[0]}</span>
          {formatDayLabel(date).split(' ').slice(1).join(' ')}
        </h2>
        <button type="button" className="secondary-button icon-only" onClick={() => go(1)} aria-label="Día siguiente"><ChevronRightIcon /></button>
      </div>

      <fieldset className="calendar-kind">
        <legend>Tipo de día</legend>
        {kindOptions.map((option) => (
          <label key={option.label} className={`calendar-kind-option ${day.kind === option.value ? 'selected' : ''}`}>
            <input type="radio" name="calendar-kind" aria-label={option.label} value={option.value ?? "none"} checked={day.kind === option.value} onChange={() => changeKind(option.value)} />
            {option.label}
          </label>
        ))}
      </fieldset>

      {isWork && (
        <div className="calendar-hours">
          <div className="field">
            <label htmlFor="calendar-center-hours">Horas centro</label>
            <input id="calendar-center-hours" aria-label="Horas centro" inputMode="decimal" value={draft.centerText} onChange={(event) => setDraft({ ...draft, centerText: event.target.value })} placeholder="0" />
          </div>
          <div className="field">
            <label htmlFor="calendar-company-hours">Horas empresa</label>
            <input id="calendar-company-hours" aria-label="Horas empresa" inputMode="decimal" value={draft.companyText} onChange={(event) => setDraft({ ...draft, companyText: event.target.value })} placeholder="0" />
          </div>
        </div>
      )}

      {(isWork || day.workLog) && (
        <div className="field">
          <label htmlFor="calendar-work-log">Qué hice</label>
          <textarea id="calendar-work-log" rows={4} value={day.workLog} onChange={(event) => update({ workLog: event.target.value })} />
        </div>
      )}

      <div className="field">
        <label htmlFor="calendar-notes">Notas</label>
        <textarea id="calendar-notes" rows={3} value={day.notes} onChange={(event) => update({ notes: event.target.value })} />
      </div>

      <fieldset className="calendar-tasks">
        <legend>Tareas</legend>
        {day.tasks.length > 0 && (
          <ul role="list">
            {day.tasks.map((task) => (
              <li key={task.id}>
                <label>
                  <input type="checkbox" aria-label={`Tarea hecha: ${task.text}`} checked={task.done} onChange={(event) => update({ tasks: day.tasks.map((item) => item.id === task.id ? { ...item, done: event.target.checked } : item) })} />
                  <span className={task.done ? 'done' : ''}>{task.text}</span>
                </label>
                <button type="button" className="icon-button" aria-label={`Borrar tarea ${task.text}`} onClick={() => update({ tasks: day.tasks.filter((item) => item.id !== task.id) })}><TrashIcon /></button>
              </li>
            ))}
          </ul>
        )}
        <div className="calendar-task-add">
          <label htmlFor="calendar-new-task" className="visually-hidden">Nueva tarea</label>
          <input id="calendar-new-task" value={newTask} placeholder="Nueva tarea" onChange={(event) => setNewTask(event.target.value)} onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              addTask()
            }
          }} />
          <button type="button" className="secondary-button" onClick={addTask} disabled={!newTask.trim()}>Añadir tarea</button>
        </div>
      </fieldset>

      {error && <p className="calendar-error" role="alert">{error}</p>}

      <div className="calendar-sheet-actions">
        <button type="button" className="secondary-button" onClick={onClose}>Cancelar</button>
        <button type="submit" className="primary-button">Guardar</button>
      </div>
    </form>
  )
}
