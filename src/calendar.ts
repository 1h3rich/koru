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
