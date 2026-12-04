import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getAvailableBalance, getCryptoBalances, getCryptoFees, splitCryptoLoss } from '../src/finance.ts'
import { getBudgetMonth, getMonthPeriod, summarizeCycleSavings } from '../src/monthlyBudget.ts'

const cycle = { cutoff: 'day-25', holidays: [], updatedAt: 0 }

test('Sent and received amounts become the received amount plus a loss', () => {
  assert.deepEqual(splitCryptoLoss(100, 99.3), { amount: 99.3, fee: 0.7 })
  assert.deepEqual(splitCryptoLoss(100, null), { amount: 100, fee: 0 })
  assert.equal(splitCryptoLoss(100, 100.01), null)
  assert.equal(splitCryptoLoss(100, 0), null)
})

test('Losses reduce only the crypto side for deposits, trades and withdrawals', () => {
  const movements = [
    { reserve: 'crypto', action: 'deposit', amount: 98.5, fee: 1.5, cryptoAsset: 'USDT', date: '2026-12-01' },
    { reserve: 'crypto', action: 'transfer', amount: 49.6, fee: 0.4, cryptoSourceAsset: 'USDT', cryptoAsset: 'BTC', date: '2026-12-02' },
    { reserve: 'crypto', action: 'withdraw', amount: 9.9, fee: 0.1, cryptoAsset: 'USDT', date: '2026-12-03' },
  ]
  const balances = getCryptoBalances(movements)
  assert.equal(Math.round(balances.get('USDT') * 100) / 100, 38.5)
  assert.equal(balances.get('BTC'), 49.6)
  assert.equal(Math.round(getCryptoFees(movements) * 100) / 100, 2)
})

test('Legacy crypto-fee expenses no longer reduce Disponible', () => {
  const income = { id: 'i', type: 'income', amount: 500, category: 'Nómina', date: '2026-12-01', description: '', createdAt: 1 }
  const legacyFee = { id: 'crypto-fee-x', type: 'expense', amount: 1.25, category: 'Comisiones cripto', date: '2026-12-02', description: '', createdAt: 1, reserveMovementId: 'x' }
  assert.equal(getAvailableBalance([income, legacyFee], [], '2026-12-04'), 500)
})

test('December 4 belongs to the December cycle that started on November 25', () => {
  assert.equal(getBudgetMonth('2026-12-04', cycle), '2026-12')
  assert.deepEqual(getMonthPeriod('2026-12', cycle), { start: '2026-11-25', end: '2026-12-24', endExclusive: '2026-12-25' })
})

test('Cycle savings report what was sent and the surplus over the monthly target', () => {
  const movements = [
    { reserve: 'savings', action: 'deposit', amount: 1250, date: '2026-11-20', affectsAvailable: true },
    { reserve: 'savings', action: 'deposit', amount: 350, date: '2026-11-26', affectsAvailable: true },
    { reserve: 'savings', action: 'deposit', amount: 249.5, date: '2026-12-02', affectsAvailable: true },
    { reserve: 'savings', action: 'withdraw', amount: 20, date: '2026-12-03', affectsAvailable: true },
    { reserve: 'crypto', action: 'deposit', amount: 100, date: '2026-12-01' },
    { reserve: 'savings', action: 'deposit', amount: 70, date: '2026-12-10' },
  ]
  assert.deepEqual(summarizeCycleSavings(movements, '2026-12', cycle, '2026-12-04', 300), { sent: 599.5, withdrawn: 20, net: 579.5, target: 300, surplus: 279.5 })
  assert.deepEqual(summarizeCycleSavings(movements, '2026-12', cycle, '2026-12-04'), { sent: 599.5, withdrawn: 20, net: 579.5, target: null, surplus: null })
})

test('Correcting an asset stores only the difference as an adjustment', async () => {
  const { createCryptoCorrection, getCryptoAdjustments } = await import('../src/finance.ts')
  const movements = [
    { id: 'a', reserve: 'crypto', action: 'deposit', amount: 100, cryptoAsset: 'BTC', date: '2026-12-01' },
    { id: 'b', reserve: 'crypto', action: 'deposit', amount: 50, cryptoAsset: 'USDT', date: '2026-12-01' },
  ]
  const loss = createCryptoCorrection(movements, 'btc', 96.8, '2026-12-04', 1, 'x')
  assert.equal(loss.action, 'withdraw')
  assert.equal(loss.amount, 3.2)
  assert.equal(loss.adjustment, true)
  const gain = createCryptoCorrection(movements, 'USDT', 50.4, '2026-12-04', 1, 'y')
  assert.equal(gain.action, 'deposit')
  assert.equal(gain.amount, 0.4)
  const all = [...movements, loss, gain]
  assert.equal(getCryptoBalances(all).get('BTC'), 96.8)
  assert.equal(getCryptoBalances(all).get('USDT'), 50.4)
  assert.equal(getCryptoAdjustments(all), -2.8)
  assert.equal(createCryptoCorrection(all, 'BTC', 96.8, '2026-12-04', 1, 'z'), null)
  assert.throws(() => createCryptoCorrection(all, 'BTC', -1, '2026-12-04', 1, 'z'))
})
