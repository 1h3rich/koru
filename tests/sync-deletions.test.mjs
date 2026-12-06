import assert from 'node:assert/strict'
import { test } from 'node:test'
import { recordDeletions, removedIds } from '../src/syncDeletions.ts'

const item = (id) => ({ id })

test('removedIds lists only items the edit removed', () => {
  assert.deepEqual(removedIds([item('a'), item('b'), item('c')], [item('a'), item('c')]), ['b'])
})

test('removedIds ignores items the edit never saw, such as ones merged in from another device', () => {
  const before = [item('a')]
  const afterSyncAndEdit = [item('a'), item('remote')]
  assert.deepEqual(removedIds(before, afterSyncAndEdit), [])
})

test('recordDeletions stamps new ids and never moves an existing stamp back', () => {
  const log = { old: 500, later: 2000 }
  recordDeletions(log, ['new', 'old', 'later'], 1000)
  assert.deepEqual(log, { old: 1000, later: 2000, new: 1000 })
})
