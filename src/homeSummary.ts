import { getAvailableBalance, isLinkedReserveTransaction } from './finance'
import { withFixedPaymentMovements } from './monthlyBudget'
import type { Loan, MonthlyBudget, ReserveMovement, Transaction } from './types'

/** Ledger behind «Disponible»: shared by the dashboard and the home screen so both show the same figure. */
export function getDashboardLedger(transactions: Transaction[], budget: MonthlyBudget): Transaction[] {
  return withFixedPaymentMovements(transactions.filter((item) => !isLinkedReserveTransaction(item)), budget)
}

export function getHomeBalance(transactions: Transaction[], loans: Loan[], reserveMovements: ReserveMovement[], budget: MonthlyBudget, today: string): number {
  return getAvailableBalance(getDashboardLedger(transactions, budget), loans, today, reserveMovements)
}
