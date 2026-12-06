import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  DEFAULT_CALENDAR_SETTINGS,
  calendarHolidays,
  dayTotalHours,
  emptyDay,
  isEmptyDay,
  mergeCalendarDays,
  upsertDay,
  validCalendarDay,
  validCalendarSettings,
  withKind,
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
