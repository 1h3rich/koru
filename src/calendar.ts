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
