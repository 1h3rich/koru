export type TransactionType = 'income' | 'expense'
export type SyncStatus = 'syncing' | 'synced' | 'offline' | 'storage-error'
export type ThemePreference = 'system' | 'light' | 'dark'
export type FeedbackTone = 'saving' | 'success' | 'warning'

export interface AppFeedback {
  id: number
  message: string
  tone: FeedbackTone
}

export interface ReceiptItem {
  id: string
  name: string
  price: number
}

export interface ReceiptDetails {
  merchant: string
  total: number
  items: ReceiptItem[]
  imageDataUrl?: string
}

export interface PurchaseBatch {
  values: number[]
  imageDataUrl?: string
  imageDataUrls?: string[]
  sources?: PurchaseBatchSource[]
}

export interface PurchaseBatchSource {
  id: string
  imageDataUrl?: string
  values: number[]
}

export interface Transaction {
  id: string
  type: TransactionType
  amount: number
  category: string
  date: string
  description: string
  createdAt: number
  updatedAt?: number
  balanceAdjustment?: boolean
  incomeReceipt?: { sourceId: string, month: string, kind: 'payroll' | 'extra' }
  reserveMovementId?: string
  receipt?: ReceiptDetails
  photos?: string[]
  purchaseBatch?: PurchaseBatch
}

export interface TransactionDraft {
  type: TransactionType
  amount: string
  category: string
  date: string
  description: string
}

export interface TransactionFormDraftData {
  draft: TransactionDraft
  receipt: ReceiptDetails | null
  purchaseBatch: PurchaseBatch | null
}

export interface TransactionFormDraftRecord {
  data?: TransactionFormDraftData
  cleared?: boolean
  updatedAt: number
}

export interface FutureSavingsPlan {
  monthlySaving: number
  incomeOverride: number | null
  pendingExpenses: number
  goalAmount?: number
  updatedAt: number
}

export type MonthCutoff = 'day-25' | 'fourth-business-day'
export type IncomePayday = MonthCutoff | 'salary-once' | 'extra'

export interface MonthlyIncome {
  month: string
  amount: number | null
  updatedAt: number
}

export interface MonthCycle {
  cutoff: MonthCutoff
  holidays: string[]
  updatedAt: number
}

export interface MonthlyIncomeSource {
  id: string
  month: string
  name: string
  payday: IncomePayday
  amount: number | null
  updatedAt: number
}

export interface ScheduledIncome extends MonthlyIncomeSource {
  amount: number
  date: string | null
}

export type ConfirmIncomeReceipt =
  | { sourceId: string, month: string, transactionId: string }
  | { sourceId: string, month: string, amount: number, date: string }

export interface FixedExpensePayment {
  expenseId: string
  month: string
  amount: number | null
  updatedAt: number
  movement?: Pick<Transaction, 'date' | 'category' | 'description' | 'createdAt'>
  transactionId?: string
}

export interface MonthlyBudget {
  incomes: MonthlyIncome[]
  incomeSources?: MonthlyIncomeSource[]
  cycle?: MonthCycle
  payments?: FixedExpensePayment[]
}

export interface FixedExpense {
  id: string
  name: string
  amount: number
  category: string
  dueDay: number | null
  active: boolean
  createdAt: number
  updatedAt?: number
}

export type LoanStatus = 'open' | 'repaid'

export interface LoanParticipant {
  id: string
  name: string
  amount: number
  status: LoanStatus
  repaidAt?: string
}

export interface Loan {
  id: string
  person: string
  reason: string
  amount: number
  lentDate: string
  dueDate: string
  status: LoanStatus
  repaidAt?: string
  participants?: LoanParticipant[]
  createdAt: number
  updatedAt?: number
}

export type ReserveType = 'savings' | 'crypto'
export type ReserveAction = 'deposit' | 'withdraw' | 'transfer'

export interface ReserveMovement {
  id: string
  reserve: ReserveType
  action: ReserveAction
  amount: number
  affectsAvailable?: boolean
  cryptoAsset?: string
  cryptoSourceAsset?: string
  fee?: number
  /** Correction to match the real value of a crypto asset (slippage, price changes…). */
  adjustment?: boolean
  description: string
  date: string
  createdAt: number
  updatedAt?: number
}

export type CalendarDayKind = 'work' | 'holiday' | 'vacation'

export interface CalendarTask {
  id: string
  text: string
  done: boolean
}

export interface CalendarDay {
  /** Same as date ('YYYY-MM-DD'): one record per day. */
  id: string
  date: string
  kind: CalendarDayKind | null
  /** Hours at the training centre. */
  centerHours: number | null
  /** Hours at the company. */
  companyHours: number | null
  workLog: string
  notes: string
  tasks: CalendarTask[]
  createdAt: number
  updatedAt: number
}

export interface CalendarSettings {
  defaultCenterHours: number
  defaultCompanyHours: number
  updatedAt: number
}
