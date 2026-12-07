import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  DEFAULT_CALENDAR_SETTINGS,
  addDays,
  MAX_BULK_DAYS,
  bulkRangeDays,
  dayVerdict,
  parseHoursInput,
  applyBulkEdit,
  summarize,
  summaryText,
  dayStatusText,
  formatDayLabel,
  hasContent,
  isWeekend,
  monthRange,
  upcomingDays,
  weekRange,
  calendarHolidays,
  dayTotalHours,
  emptyDay,
  isEmptyDay,
  mergeCalendarDays,
  upsertDay,
  validCalendarDay,
  validCalendarSettings,
  withKind,
  importCalendarDays,
} from '../src/calendar.ts'

const day = (date, extra = {}) => ({ ...emptyDay(date, 1), ...extra })
const work = (date, centerHours, companyHours, extra = {}) => day(date, { kind: 'work', centerHours, companyHours, ...extra })

test('validCalendarDay accepts a mixed work day', () => {
  assert.equal(validCalendarDay(work('2026-12-07', 4, 4)), true)
})

test('validCalendarDay rejects malformed days', () => {
  assert.equal(validCalendarDay({ ...work('2026-12-07', 4, 4), id: '2026-12-08' }), false)
  assert.equal(validCalendarDay(day('2026-13-01')), false)
  assert.equal(validCalendarDay(day('2026-12-07', { kind: 'sick' })), false)
  assert.equal(validCalendarDay(work('2026-12-07', 7.3, null)), false)
  assert.equal(validCalendarDay(work('2026-12-07', 20, 8)), false)
  assert.equal(validCalendarDay(day('2026-12-07', { kind: 'holiday', companyHours: 8 })), false)
  assert.equal(validCalendarDay(day('2026-12-07', { tasks: [{ id: 'a', text: 1 }] })), false)
})

test('validCalendarSettings accepts defaults and rejects out-of-range hours', () => {
  assert.equal(validCalendarSettings(DEFAULT_CALENDAR_SETTINGS), true)
  assert.deepEqual(DEFAULT_CALENDAR_SETTINGS, { defaultCenterHours: 0, defaultCompanyHours: 8, updatedAt: 0 })
  assert.equal(validCalendarSettings({ defaultCenterHours: 20, defaultCompanyHours: 8, updatedAt: 1 }), false)
})

test('isEmptyDay ignores whitespace and detects any content', () => {
  assert.equal(isEmptyDay(emptyDay('2026-12-07', 1)), true)
  assert.equal(isEmptyDay(day('2026-12-07', { notes: 'x' })), false)
  assert.equal(isEmptyDay(day('2026-12-07', { tasks: [{ id: 'a', text: 'a', done: false }] })), false)
  assert.equal(isEmptyDay(day('2026-12-07', { kind: 'vacation' })), false)
  assert.equal(isEmptyDay(day('2026-12-07', { notes: '  ' })), true)
})

test('withKind applies default hours, clears hours off work and keeps the work log', () => {
  const started = withKind(day('2026-12-07'), 'work', DEFAULT_CALENDAR_SETTINGS)
  assert.equal(started.centerHours, 0)
  assert.equal(started.companyHours, 8)
  const holiday = withKind(work('2026-12-07', 4, 4, { workLog: 'migración' }), 'holiday', DEFAULT_CALENDAR_SETTINGS)
  assert.equal(holiday.kind, 'holiday')
  assert.equal(holiday.centerHours, null)
  assert.equal(holiday.companyHours, null)
  assert.equal(holiday.workLog, 'migración')
  const kept = withKind(work('2026-12-07', 4, 4), 'work', DEFAULT_CALENDAR_SETTINGS)
  assert.equal(kept.centerHours, 4)
  assert.equal(kept.companyHours, 4)
})

test('upsertDay inserts sorted, replaces by id and removes empty days', () => {
  let days = upsertDay([], work('2026-12-09', 4, 4))
  days = upsertDay(days, work('2026-12-07', 0, 8))
  assert.deepEqual(days.map((item) => item.date), ['2026-12-07', '2026-12-09'])
  days = upsertDay(days, day('2026-12-07', { kind: 'holiday' }))
  assert.equal(days.length, 2)
  assert.equal(days[0].kind, 'holiday')
  days = upsertDay(days, emptyDay('2026-12-07', 2))
  assert.deepEqual(days.map((item) => item.date), ['2026-12-09'])
})

test('mergeCalendarDays keeps the newest version and honours deletions', () => {
  const older = work('2026-12-07', 4, 4, { updatedAt: 10 })
  const newer = work('2026-12-07', 0, 8, { updatedAt: 20 })
  assert.equal(mergeCalendarDays([older], [newer], {})[0].companyHours, 8)
  assert.equal(mergeCalendarDays([newer], [older], {})[0].companyHours, 8)
  assert.equal(mergeCalendarDays([work('2026-12-07', 4, 4, { updatedAt: 40 })], [], { '2026-12-07': 50 }).length, 0)
  assert.equal(mergeCalendarDays([work('2026-12-07', 4, 4, { updatedAt: 60 })], [], { '2026-12-07': 50 }).length, 1)
})

test('calendarHolidays lists only holidays, sorted', () => {
  const days = [day('2026-12-25', { kind: 'holiday' }), day('2026-12-24', { kind: 'vacation' }), day('2026-12-08', { kind: 'holiday' })]
  assert.deepEqual(calendarHolidays(days), ['2026-12-08', '2026-12-25'])
})

test('dayTotalHours adds centre and company hours', () => {
  assert.equal(dayTotalHours(work('2026-12-07', 4, 4)), 8)
  assert.equal(dayTotalHours(work('2026-12-07', null, null)), 0)
  assert.equal(dayTotalHours(work('2026-12-07', 3.25, 4.25)), 7.5)
})

test('upcomingDays crosses month and year boundaries', () => {
  const result = upcomingDays([work('2026-12-30', 4, 4)], '2026-12-29', 5)
  assert.deepEqual(result.map((item) => item.date), ['2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'])
  assert.equal(result[0].day, null)
  assert.equal(result[1].day?.centerHours, 4)
})

test('addDays and isWeekend use calendar dates', () => {
  assert.equal(addDays('2027-02-28', 1), '2027-03-01')
  assert.equal(addDays('2027-01-01', -1), '2026-12-31')
  assert.equal(isWeekend('2026-12-12'), true)
  assert.equal(isWeekend('2026-12-14'), false)
})

test('dayStatusText says whether and how much you work', () => {
  assert.equal(dayStatusText(work('2026-12-07', 4, 4), '2026-12-07'), 'Centro 4 h + Empresa 4 h')
  assert.equal(dayStatusText(work('2026-12-07', 0, 8), '2026-12-07'), 'Empresa 8 h')
  assert.equal(dayStatusText(work('2026-12-07', 6, null), '2026-12-07'), 'Centro 6 h')
  assert.equal(dayStatusText(work('2026-12-07', 3.5, 0), '2026-12-07'), 'Centro 3,5 h')
  assert.equal(dayStatusText(work('2026-12-07', null, null), '2026-12-07'), 'Trabajo')
  assert.equal(dayStatusText(day('2026-12-08', { kind: 'holiday' }), '2026-12-08'), 'Festivo · no trabajas')
  assert.equal(dayStatusText(day('2026-12-28', { kind: 'vacation' }), '2026-12-28'), 'Vacaciones · no trabajas')
  assert.equal(dayStatusText(null, '2026-12-12'), 'Fin de semana · no trabajas')
  assert.equal(dayStatusText(null, '2026-12-14'), 'Sin horario')
  assert.equal(dayStatusText(day('2026-12-14', { notes: 'x' }), '2026-12-14'), 'Sin horario')
})

test('hasContent detects work log, notes or tasks', () => {
  assert.equal(hasContent(null), false)
  assert.equal(hasContent(work('2026-12-07', 4, 4)), false)
  assert.equal(hasContent(work('2026-12-07', 4, 4, { workLog: 'x' })), true)
  assert.equal(hasContent(day('2026-12-07', { tasks: [{ id: 'a', text: 'a', done: true }] })), true)
})

test('weekRange runs Monday to Sunday and monthRange covers the month', () => {
  assert.deepEqual(weekRange('2026-12-10'), { from: '2026-12-07', to: '2026-12-13' })
  assert.deepEqual(weekRange('2026-12-13'), { from: '2026-12-07', to: '2026-12-13' })
  assert.deepEqual(weekRange('2026-12-07'), { from: '2026-12-07', to: '2026-12-13' })
  assert.deepEqual(monthRange('2027-02'), { from: '2027-02-01', to: '2027-02-28' })
})

test('formatDayLabel writes the Spanish weekday and date', () => {
  assert.equal(formatDayLabel('2026-12-07'), 'Lunes 7 de diciembre')
})

const bulk = (extra) => ({ from: '2026-12-07', to: '2026-12-13', kind: 'work', centerHours: null, companyHours: null, weekdaysOnly: true, overwrite: false, ...extra })

test('applyBulkEdit marks weekdays as work with the default hours', () => {
  const result = applyBulkEdit([], bulk(), DEFAULT_CALENDAR_SETTINGS, 99)
  assert.equal(result.changed.length, 5)
  assert.deepEqual(result.days.map((item) => item.date), ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11'])
  assert.ok(result.days.every((item) => item.kind === 'work' && item.centerHours === 0 && item.companyHours === 8 && item.updatedAt === 99 && item.createdAt === 99))
  assert.deepEqual(result.skipped, [])
})

test('applyBulkEdit skips days already marked with another type unless overwriting', () => {
  const holiday = day('2026-12-08', { kind: 'holiday' })
  const kept = applyBulkEdit([holiday], bulk(), DEFAULT_CALENDAR_SETTINGS, 99)
  assert.deepEqual(kept.skipped, [{ date: '2026-12-08', kind: 'holiday' }])
  assert.equal(kept.days.find((item) => item.date === '2026-12-08').kind, 'holiday')
  const replaced = applyBulkEdit([holiday], bulk({ overwrite: true }), DEFAULT_CALENDAR_SETTINGS, 99)
  assert.equal(replaced.days.find((item) => item.date === '2026-12-08').kind, 'work')
  assert.deepEqual(replaced.skipped, [])
})

test('applyBulkEdit keeps existing work hours when none are given', () => {
  const existing = work('2026-12-07', 4, 4)
  const result = applyBulkEdit([existing], bulk({ to: '2026-12-07' }), DEFAULT_CALENDAR_SETTINGS, 99)
  assert.deepEqual(result.changed, [])
  assert.equal(result.days[0].centerHours, 4)
  assert.equal(result.days[0].updatedAt, 1)
})

test('applyBulkEdit fills a missing hour field from the default working day', () => {
  const result = applyBulkEdit([], bulk({ to: '2026-12-07', centerHours: 6 }), DEFAULT_CALENDAR_SETTINGS, 99)
  assert.equal(result.days[0].centerHours, 6)
  assert.equal(result.days[0].companyHours, 8)
})

test('applyBulkEdit includes weekends when weekdaysOnly is off', () => {
  const result = applyBulkEdit([], bulk({ kind: 'vacation', weekdaysOnly: false }), DEFAULT_CALENDAR_SETTINGS, 99)
  assert.equal(result.changed.length, 7)
  assert.ok(result.days.every((item) => item.centerHours === null && item.companyHours === null))
})

test('applyBulkEdit clear removes the type and drops days left empty', () => {
  const withNotes = day('2026-12-08', { kind: 'holiday', notes: 'x' })
  const bare = day('2026-12-09', { kind: 'holiday' })
  const result = applyBulkEdit([withNotes, bare], bulk({ kind: 'clear' }), DEFAULT_CALENDAR_SETTINGS, 99)
  assert.deepEqual(result.days.map((item) => [item.date, item.kind, item.notes]), [['2026-12-08', null, 'x']])
  assert.deepEqual(result.changed, ['2026-12-08', '2026-12-09'])
})

test('applyBulkEdit never touches work log, notes or tasks', () => {
  const existing = day('2026-12-07', { workLog: 'w', notes: 'n', tasks: [{ id: 't', text: 't', done: false }] })
  const [result] = applyBulkEdit([existing], bulk({ to: '2026-12-07' }), DEFAULT_CALENDAR_SETTINGS, 99).days
  assert.equal(result.workLog, 'w')
  assert.equal(result.notes, 'n')
  assert.equal(result.tasks.length, 1)
})

const week = [
  work('2026-12-07', 4, 4, { workLog: 'Migración' }),
  work('2026-12-08', 0, 8),
  work('2026-12-09', null, null, { notes: 'Médico', tasks: [{ id: 'a', text: 'a', done: true }, { id: 'b', text: 'b', done: false }] }),
  day('2026-12-10', { kind: 'holiday' }),
  day('2026-12-11', { kind: 'vacation' }),
  work('2026-12-14', 4, 4),
]

test('summarize counts days and hours inside the range', () => {
  const summary = summarize(week, '2026-12-07', '2026-12-13')
  assert.equal(summary.workedDays, 3)
  assert.equal(summary.holidays, 1)
  assert.equal(summary.vacationDays, 1)
  assert.equal(summary.centerHours, 4)
  assert.equal(summary.companyHours, 12)
  assert.equal(summary.totalHours, 16)
  assert.equal(summary.averageHours, 16 / 3)
  assert.equal(summary.workDaysWithoutHours, 1)
  assert.deepEqual(summary.entries.map((item) => item.date), ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11'])
})

test('summarize has no average without work days', () => {
  assert.equal(summarize([day('2026-12-10', { kind: 'holiday' })], '2026-12-07', '2026-12-13').averageHours, null)
})

test('summaryText is readable plain text', () => {
  const text = summaryText(summarize(week, '2026-12-07', '2026-12-13'))
  const lines = text.split('\n')
  assert.equal(lines[0], 'Resumen del Lunes 7 de diciembre al Domingo 13 de diciembre')
  assert.ok(lines.includes('Días trabajados: 3 · Festivos: 1 · Vacaciones: 1'))
  assert.ok(lines.includes('Horas: centro 4 h · empresa 12 h · total 16 h'))
  assert.ok(lines.some((line) => line.startsWith('Lunes 7 de diciembre')))
  assert.ok(lines.includes('  Qué hice: Migración'))
  assert.ok(lines.includes('  Notas: Médico'))
  assert.ok(lines.includes('  Tareas: [x] a; [ ] b'))
})

test('parseHoursInput reads Spanish decimals and empty fields', () => {
  assert.equal(parseHoursInput('7,5'), 7.5)
  assert.equal(parseHoursInput(' 8 '), 8)
  assert.equal(parseHoursInput('3.25'), 3.25)
  assert.equal(parseHoursInput(''), null)
  assert.ok(Number.isNaN(parseHoursInput('ocho')))
  assert.ok(Number.isNaN(parseHoursInput('7,3')))
  assert.ok(Number.isNaN(parseHoursInput('25')))
})

test('dayVerdict gives a short answer and one detail line', () => {
  assert.deepEqual(dayVerdict(work('2026-12-07', 4, 7.5), '2026-12-07'), { working: true, verdict: 'Trabajas', detail: 'Centro 4 h + Empresa 7,5 h' })
  assert.deepEqual(dayVerdict(day('2026-12-08', { kind: 'holiday' }), '2026-12-08'), { working: false, verdict: 'No trabajas', detail: 'Festivo' })
  assert.deepEqual(dayVerdict(day('2026-12-28', { kind: 'vacation' }), '2026-12-28'), { working: false, verdict: 'No trabajas', detail: 'Vacaciones' })
  assert.deepEqual(dayVerdict(null, '2026-12-12'), { working: false, verdict: 'No trabajas', detail: 'Fin de semana' })
  assert.deepEqual(dayVerdict(null, '2026-12-14'), { working: null, verdict: 'Sin horario', detail: 'Nada apuntado' })
})

test('bulkRangeDays counts inclusive days and caps long ranges', () => {
  assert.equal(bulkRangeDays('2026-12-07', '2026-12-13'), 7)
  assert.equal(bulkRangeDays('2026-12-13', '2026-12-07'), 0)
  assert.equal(MAX_BULK_DAYS, 366)
  assert.equal(bulkRangeDays('0002-12-06', '2026-12-06') > MAX_BULK_DAYS, true)
})

test('applyBulkEdit refuses ranges longer than the cap', () => {
  const result = applyBulkEdit([], bulk({ from: '2025-01-01', to: '2026-12-31' }), DEFAULT_CALENDAR_SETTINGS, 99)
  assert.deepEqual(result, { days: [], changed: [], skipped: [] })
})

test('applyBulkEdit handles a full year quickly', () => {
  const started = Date.now()
  const result = applyBulkEdit([], bulk({ from: '2027-01-01', to: '2027-12-31', weekdaysOnly: false }), DEFAULT_CALENDAR_SETTINGS, 99)
  assert.equal(result.days.length, 365)
  assert.ok(Date.now() - started < 500)
})

test('importCalendarDays adds new days and keeps days already written', () => {
  const mine = work('2026-12-07', 4, 4, { workLog: 'Reunión', updatedAt: 50 })
  const file = { version: 1, transactions: [], calendarDays: [day('2026-12-07', { kind: 'holiday', updatedAt: 10 }), day('2026-12-08', { kind: 'holiday', updatedAt: 10 })] }
  const result = importCalendarDays([mine], file)
  assert.deepEqual(result.days.map((item) => item.date), ['2026-12-07', '2026-12-08'])
  assert.equal(result.days[0], mine)
  assert.deepEqual({ added: result.added, updated: result.updated }, { added: 1, updated: 0 })
})

test('importCalendarDays updates older days, takes a bare list, and rejects bad files', () => {
  const old = work('2026-12-09', 4, 4, { updatedAt: 5 })
  const newer = work('2026-12-09', 0, 8, { updatedAt: 9 })
  const result = importCalendarDays([old], [newer])
  assert.deepEqual({ added: result.added, updated: result.updated, company: result.days[0].companyHours }, { added: 0, updated: 1, company: 8 })
  assert.equal(importCalendarDays([], { calendarDays: [{ id: 'x', date: 'x' }] }), null)
  assert.equal(importCalendarDays([], { transactions: [] }), null)
  assert.equal(importCalendarDays([], 'nope'), null)
})
