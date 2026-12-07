import type { CalendarDay, CalendarDayKind, CalendarSettings, CalendarTask } from './types'

// This module is loaded directly by `node --test`: keep it free of runtime imports
// and non-erasable TypeScript syntax.

export const DEFAULT_CALENDAR_SETTINGS: CalendarSettings = { defaultCenterHours: 0, defaultCompanyHours: 8, updatedAt: 0 }

const dateFormat = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
const kinds: CalendarDayKind[] = ['work', 'holiday', 'vacation']

export function validCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !dateFormat.test(value)) return false
  return new Date(`${value}T00:00:00Z`).toISOString().slice(0, 10) === value
}

export function validHours(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 24 && Number.isInteger(value * 4)
}

function validTask(value: unknown): value is CalendarTask {
  if (!value || typeof value !== 'object') return false
  const task = value as Partial<CalendarTask>
  return typeof task.id === 'string' && task.id.length > 0 && typeof task.text === 'string' && typeof task.done === 'boolean'
}

export function validCalendarDay(value: unknown): value is CalendarDay {
  if (!value || typeof value !== 'object') return false
  const day = value as Partial<CalendarDay>
  if (!validCalendarDate(day.date) || day.id !== day.date) return false
  if (day.kind !== null && !kinds.includes(day.kind as CalendarDayKind)) return false
  const hours = [day.centerHours, day.companyHours]
  if (!hours.every((item) => item === null || validHours(item))) return false
  if (day.kind !== 'work' && hours.some((item) => item !== null)) return false
  if ((day.centerHours ?? 0) + (day.companyHours ?? 0) > 24) return false
  return typeof day.workLog === 'string' && typeof day.notes === 'string'
    && Array.isArray(day.tasks) && day.tasks.every(validTask)
    && Number.isFinite(day.createdAt) && Number.isFinite(day.updatedAt)
}

export function validCalendarSettings(value: unknown): value is CalendarSettings {
  if (!value || typeof value !== 'object') return false
  const settings = value as Partial<CalendarSettings>
  return validHours(settings.defaultCenterHours) && validHours(settings.defaultCompanyHours)
    && settings.defaultCenterHours + settings.defaultCompanyHours <= 24
    && Number.isFinite(settings.updatedAt)
}

export function emptyDay(date: string, now: number): CalendarDay {
  return { id: date, date, kind: null, centerHours: null, companyHours: null, workLog: '', notes: '', tasks: [], createdAt: now, updatedAt: now }
}

export function isEmptyDay(day: CalendarDay): boolean {
  return day.kind === null && day.centerHours === null && day.companyHours === null
    && !day.workLog.trim() && !day.notes.trim() && day.tasks.length === 0
}

export function withKind(day: CalendarDay, kind: CalendarDayKind | null, settings: CalendarSettings): CalendarDay {
  if (kind !== 'work') return { ...day, kind, centerHours: null, companyHours: null }
  if (day.kind === 'work') return day
  return { ...day, kind, centerHours: settings.defaultCenterHours, companyHours: settings.defaultCompanyHours }
}

export function upsertDay(days: CalendarDay[], day: CalendarDay): CalendarDay[] {
  const rest = days.filter((item) => item.id !== day.id)
  if (isEmptyDay(day)) return rest
  return [...rest, day].sort((a, b) => a.date.localeCompare(b.date))
}

export function mergeCalendarDays(first: CalendarDay[], second: CalendarDay[], deletions: Record<string, number>): CalendarDay[] {
  const merged = new Map<string, CalendarDay>()
  for (const day of [...first, ...second]) {
    const current = merged.get(day.id)
    if (!current || day.updatedAt > current.updatedAt) merged.set(day.id, day)
  }
  return [...merged.values()]
    .filter((day) => (deletions[day.id] ?? 0) < day.updatedAt)
    .sort((a, b) => a.date.localeCompare(b.date))
}

export interface CalendarImport {
  days: CalendarDay[]
  added: number
  updated: number
}

/**
 * Reads days from a Koru backup (or a bare list of days) and merges them in.
 * A day already in Koru stays unless the file's copy is newer. Returns null when
 * the file holds no valid calendar days.
 */
export function importCalendarDays(current: CalendarDay[], file: unknown): CalendarImport | null {
  const incoming = Array.isArray(file) ? file : (file && typeof file === 'object' ? (file as { calendarDays?: unknown }).calendarDays : undefined)
  if (!Array.isArray(incoming) || incoming.length === 0 || !incoming.every(validCalendarDay)) return null
  const byId = new Map(current.map((day) => [day.id, day]))
  let added = 0
  let updated = 0
  for (const day of incoming) {
    const existing = byId.get(day.id)
    if (!existing) added += 1
    else if (day.updatedAt > existing.updatedAt) updated += 1
    else continue
    byId.set(day.id, day)
  }
  return { days: [...byId.values()].sort((a, b) => a.date.localeCompare(b.date)), added, updated }
}

export function calendarHolidays(days: CalendarDay[]): string[] {
  return days.filter((day) => day.kind === 'holiday').map((day) => day.date).sort()
}

export function dayTotalHours(day: CalendarDay): number {
  return (day.centerHours ?? 0) + (day.companyHours ?? 0)
}

function utcDate(date: string): Date {
  return new Date(`${date}T00:00:00Z`)
}

export function addDays(date: string, offset: number): string {
  const value = utcDate(date)
  value.setUTCDate(value.getUTCDate() + offset)
  return value.toISOString().slice(0, 10)
}

export function isWeekend(date: string): boolean {
  const weekday = utcDate(date).getUTCDay()
  return weekday === 0 || weekday === 6
}

export function upcomingDays(days: CalendarDay[], today: string, count: number): { date: string, day: CalendarDay | null }[] {
  const byDate = new Map(days.map((day) => [day.date, day]))
  return Array.from({ length: count }, (_, index) => {
    const date = addDays(today, index)
    return { date, day: byDate.get(date) ?? null }
  })
}

const hoursFormat = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 })

export function formatHours(hours: number): string {
  return `${hoursFormat.format(hours)} h`
}

export function workHoursText(day: CalendarDay): string {
  const parts = [
    day.centerHours ? `Centro ${formatHours(day.centerHours)}` : null,
    day.companyHours ? `Empresa ${formatHours(day.companyHours)}` : null,
  ].filter(Boolean)
  return parts.length ? parts.join(' + ') : 'Trabajo'
}

export function dayStatusText(day: CalendarDay | null, date: string): string {
  if (day?.kind === 'work') return workHoursText(day)
  if (day?.kind === 'holiday') return 'Festivo · no trabajas'
  if (day?.kind === 'vacation') return 'Vacaciones · no trabajas'
  return isWeekend(date) ? 'Fin de semana · no trabajas' : 'Sin horario'
}

export function hasContent(day: CalendarDay | null): boolean {
  return Boolean(day && (day.workLog.trim() || day.notes.trim() || day.tasks.length > 0))
}

export function weekRange(date: string): { from: string, to: string } {
  const mondayOffset = (utcDate(date).getUTCDay() + 6) % 7
  const from = addDays(date, -mondayOffset)
  return { from, to: addDays(from, 6) }
}

export function monthRange(month: string): { from: string, to: string } {
  const from = `${month}-01`
  const next = utcDate(from)
  next.setUTCMonth(next.getUTCMonth() + 1)
  return { from, to: addDays(next.toISOString().slice(0, 10), -1) }
}

const dayLabelFormat = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })

export function formatDayLabel(date: string): string {
  const label = dayLabelFormat.format(utcDate(date)).replace(',', '')
  return label.charAt(0).toUpperCase() + label.slice(1)
}

export interface BulkEdit {
  from: string
  to: string
  kind: CalendarDayKind | 'clear'
  centerHours: number | null
  companyHours: number | null
  weekdaysOnly: boolean
  overwrite: boolean
}

export interface BulkEditResult {
  days: CalendarDay[]
  changed: string[]
  skipped: { date: string, kind: CalendarDayKind }[]
}

function sameSchedule(a: CalendarDay, b: CalendarDay): boolean {
  return a.kind === b.kind && a.centerHours === b.centerHours && a.companyHours === b.companyHours
}

export const MAX_BULK_DAYS = 366

/** Inclusive number of days in a range; 0 when it is empty or reversed. */
export function bulkRangeDays(from: string, to: string): number {
  if (!validCalendarDate(from) || !validCalendarDate(to) || from > to) return 0
  return Math.round((utcDate(to).getTime() - utcDate(from).getTime()) / 86_400_000) + 1
}

/** Sets type and hours on a range of days. Work logs, notes and tasks are never touched. */
export function applyBulkEdit(days: CalendarDay[], edit: BulkEdit, settings: CalendarSettings, now: number): BulkEditResult {
  const length = bulkRangeDays(edit.from, edit.to)
  if (length === 0 || length > MAX_BULK_DAYS) return { days, changed: [], skipped: [] }
  const byDate = new Map(days.map((day) => [day.date, day]))
  const changed: string[] = []
  const skipped: BulkEditResult['skipped'] = []
  for (let date = edit.from; date <= edit.to; date = addDays(date, 1)) {
    if (edit.weekdaysOnly && isWeekend(date)) continue
    const existing = byDate.get(date)
    const current = existing ?? emptyDay(date, now)
    if (edit.kind !== 'clear' && current.kind !== null && current.kind !== edit.kind && !edit.overwrite) {
      skipped.push({ date, kind: current.kind })
      continue
    }
    let updated: CalendarDay
    if (edit.kind === 'clear') {
      updated = { ...current, kind: null, centerHours: null, companyHours: null }
    } else if (edit.kind === 'work') {
      const keep = current.kind === 'work'
      updated = {
        ...current,
        kind: 'work',
        centerHours: edit.centerHours ?? (keep && current.centerHours !== null ? current.centerHours : settings.defaultCenterHours),
        companyHours: edit.companyHours ?? (keep && current.companyHours !== null ? current.companyHours : settings.defaultCompanyHours),
      }
    } else {
      updated = { ...current, kind: edit.kind, centerHours: null, companyHours: null }
    }
    if (existing ? sameSchedule(existing, updated) : isEmptyDay(updated)) continue
    changed.push(date)
    if (isEmptyDay(updated)) byDate.delete(date)
    else byDate.set(date, { ...updated, updatedAt: now })
  }
  if (changed.length === 0) return { days, changed, skipped }
  return { days: [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date)), changed, skipped }
}

export interface CalendarSummary {
  from: string
  to: string
  workedDays: number
  holidays: number
  vacationDays: number
  centerHours: number
  companyHours: number
  totalHours: number
  averageHours: number | null
  workDaysWithoutHours: number
  entries: CalendarDay[]
}

export function summarize(days: CalendarDay[], from: string, to: string): CalendarSummary {
  const entries = days.filter((day) => day.date >= from && day.date <= to && !isEmptyDay(day)).sort((a, b) => a.date.localeCompare(b.date))
  const workDays = entries.filter((day) => day.kind === 'work')
  const centerHours = workDays.reduce((total, day) => total + (day.centerHours ?? 0), 0)
  const companyHours = workDays.reduce((total, day) => total + (day.companyHours ?? 0), 0)
  const totalHours = centerHours + companyHours
  return {
    from,
    to,
    workedDays: workDays.length,
    holidays: entries.filter((day) => day.kind === 'holiday').length,
    vacationDays: entries.filter((day) => day.kind === 'vacation').length,
    centerHours,
    companyHours,
    totalHours,
    averageHours: workDays.length ? totalHours / workDays.length : null,
    workDaysWithoutHours: workDays.filter((day) => dayTotalHours(day) === 0).length,
    entries,
  }
}

export function summaryText(summary: CalendarSummary): string {
  const lines = [
    `Resumen del ${formatDayLabel(summary.from)} al ${formatDayLabel(summary.to)}`,
    `Días trabajados: ${summary.workedDays} · Festivos: ${summary.holidays} · Vacaciones: ${summary.vacationDays}`,
    `Horas: centro ${formatHours(summary.centerHours)} · empresa ${formatHours(summary.companyHours)} · total ${formatHours(summary.totalHours)}`,
  ]
  if (summary.averageHours !== null) lines.push(`Media: ${formatHours(Math.round(summary.averageHours * 100) / 100)} por día trabajado`)
  if (summary.workDaysWithoutHours > 0) lines.push(`Días de trabajo sin horas: ${summary.workDaysWithoutHours}`)
  for (const day of summary.entries) {
    lines.push('', `${formatDayLabel(day.date)} · ${dayStatusText(day, day.date)}`)
    if (day.workLog.trim()) lines.push(`  Qué hice: ${day.workLog.trim()}`)
    if (day.notes.trim()) lines.push(`  Notas: ${day.notes.trim()}`)
    if (day.tasks.length) lines.push(`  Tareas: ${day.tasks.map((task) => `[${task.done ? 'x' : ' '}] ${task.text}`).join('; ')}`)
  }
  return lines.join('\n')
}

/** '' → null (no hours); a valid quarter-hour amount → number; anything else → NaN. */
export function parseHoursInput(text: string): number | null {
  const trimmed = text.trim()
  if (!trimmed) return null
  if (!/^\d{1,2}([.,]\d{1,2})?$/.test(trimmed)) return Number.NaN
  const value = Number(trimmed.replace(',', '.'))
  return validHours(value) ? value : Number.NaN
}

export function hoursInputText(hours: number | null): string {
  return hours === null ? '' : String(hours).replace('.', ',')
}

/** Short answer for the upcoming-days list: whether you work, plus one detail line. */
export function dayVerdict(day: CalendarDay | null, date: string): { working: boolean | null, verdict: string, detail: string } {
  if (day?.kind === 'work') return { working: true, verdict: 'Trabajas', detail: workHoursText(day) }
  if (day?.kind === 'holiday') return { working: false, verdict: 'No trabajas', detail: 'Festivo' }
  if (day?.kind === 'vacation') return { working: false, verdict: 'No trabajas', detail: 'Vacaciones' }
  if (isWeekend(date)) return { working: false, verdict: 'No trabajas', detail: 'Fin de semana' }
  return { working: null, verdict: 'Sin horario', detail: 'Nada apuntado' }
}
