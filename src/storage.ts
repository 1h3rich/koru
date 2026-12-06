import type { CalendarDay, CalendarSettings, FixedExpense, FutureSavingsPlan, Loan, MonthlyBudget, ReserveMovement, Transaction, TransactionFormDraftRecord } from './types'
import { buildPurchaseBatch, getPurchaseBatchSources, withoutPurchaseBatchImages } from './purchaseBatch'
import { validFutureSavingsPlan } from './futureSavings'
import { validFixedExpense } from './fixedExpenses'
import { mergeMonthlyBudgets, validMonthlyBudget } from './monthlyBudget'
import { DEFAULT_CALENDAR_SETTINGS, mergeCalendarDays, validCalendarDay, validCalendarSettings } from './calendar'

const TRANSACTIONS_KEY = 'koru.transactions.v1'
const RESERVES_KEY = 'koru.reserves.v1'
const LOANS_KEY = 'koru.loans.v1'
const FUTURE_SAVINGS_KEY = 'koru.future-savings.v1'
const FIXED_EXPENSES_KEY = 'koru.fixed-expenses.v1'
const MONTHLY_BUDGET_KEY = 'koru.monthly-budget.v1'
const TRANSACTION_DRAFT_KEY = 'koru.transaction-draft.v1'
const DELETIONS_KEY = 'koru.deletions.v1'
const CALENDAR_DAYS_KEY = 'koru.calendar.v1'
const CALENDAR_SETTINGS_KEY = 'koru.calendar-settings.v1'
const SESSION_TOKEN_KEY = 'koru.cloud.token.v1'
const SESSION_ENCRYPTION_KEY = 'koru.cloud.key.v1'
const KEY_DERIVATION_SALT = 'koru-private-sync-v1'
const KEY_DERIVATION_ITERATIONS = 310_000
const OFFLINE_SESSION = 'offline'
const LOCAL_PASSWORD_HASH = '9ec20861648a786be50248d6014ea97f360a03df3f486502ec36b82093e01c23'
const MAX_CLOUD_PLAINTEXT_BYTES = 3_200_000

export interface CloudSnapshot {
  transactions: Transaction[]
  reserveMovements: ReserveMovement[]
  loans: Loan[]
  fixedExpenses: FixedExpense[]
  monthlyBudget?: MonthlyBudget
  deletions?: DeletionLog
  updatedAt: number
  futureSavings?: FutureSavingsPlan
  transactionDraft?: TransactionFormDraftRecord
  calendarDays?: CalendarDay[]
  calendarSettings?: CalendarSettings
}

export interface SyncState {
  transactions: Transaction[]
  reserveMovements: ReserveMovement[]
  loans: Loan[]
  futureSavings: FutureSavingsPlan | null
  transactionDraft: TransactionFormDraftRecord | null
  fixedExpenses: FixedExpense[]
  monthlyBudget?: MonthlyBudget
  calendarDays: CalendarDay[]
  calendarSettings: CalendarSettings
  /** Days this save deleted. Calendar deletions are explicit so days pulled in by a sync are never mistaken for deleted ones. */
  calendarDeletions?: string[]
}

interface DeletionLog {
  transactions: Record<string, number>
  reserveMovements: Record<string, number>
  loans: Record<string, number>
  fixedExpenses: Record<string, number>
  calendarDays: Record<string, number>
}

interface EncryptedPayload {
  version: 1
  iv: string
  data: string
}

interface SyncResponse {
  token?: string
  found?: boolean
  payload?: EncryptedPayload
  saved?: boolean
  revision?: number
  error?: string
}

export class InvalidPasswordError extends Error {}
export class SyncUnavailableError extends Error {}
class SyncConflictError extends Error {}

let syncQueue: Promise<void> = Promise.resolve()

function bytesToBase64(bytes: Uint8Array): string {
  let binary = ''
  bytes.forEach((byte) => { binary += String.fromCharCode(byte) })
  return btoa(binary)
}

function base64ToBytes(value: string): Uint8Array<ArrayBuffer> {
  const binary = atob(value)
  return Uint8Array.from(binary, (character) => character.charCodeAt(0))
}

async function deriveEncryptionKey(password: string): Promise<string> {
  const material = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const bits = await crypto.subtle.deriveBits({
    name: 'PBKDF2',
    hash: 'SHA-256',
    salt: new TextEncoder().encode(KEY_DERIVATION_SALT),
    iterations: KEY_DERIVATION_ITERATIONS,
  }, material, 256)
  return bytesToBase64(new Uint8Array(bits))
}

async function hashPassword(password: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(password))
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

async function importEncryptionKey(encodedKey: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', base64ToBytes(encodedKey), 'AES-GCM', false, ['encrypt', 'decrypt'])
}

async function encryptSnapshot(snapshot: CloudSnapshot, encodedKey: string): Promise<EncryptedPayload> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await importEncryptionKey(encodedKey)
  const plaintext = new TextEncoder().encode(JSON.stringify(snapshot))
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plaintext)
  return { version: 1, iv: bytesToBase64(iv), data: bytesToBase64(new Uint8Array(encrypted)) }
}

async function decryptSnapshot(payload: EncryptedPayload, encodedKey: string): Promise<CloudSnapshot> {
  const key = await importEncryptionKey(encodedKey)
  const decrypted = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: base64ToBytes(payload.iv) },
    key,
    base64ToBytes(payload.data),
  )
  return JSON.parse(new TextDecoder().decode(decrypted)) as CloudSnapshot
}

async function callSync(body: Record<string, unknown>, token?: string): Promise<SyncResponse> {
  let response: Response
  try {
    response = await fetch('/api/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
    })
  } catch {
    throw new SyncUnavailableError('No hay conexión con Koru.')
  }

  const result = await response.json().catch(() => ({})) as SyncResponse
  if (response.status === 401 && body.action === 'login') throw new InvalidPasswordError()
  if (response.status === 409) throw new SyncConflictError(result.error || 'Hay cambios nuevos en otro dispositivo.')
  if (!response.ok) throw new SyncUnavailableError(result.error || 'No se pudo sincronizar.')
  return result
}

function emptyDeletions(): DeletionLog {
  return { transactions: {}, reserveMovements: {}, loans: {}, fixedExpenses: {}, calendarDays: {} }
}

function normalizeSnapshot(snapshot: Partial<CloudSnapshot>): CloudSnapshot {
  return {
    transactions: compactTransactions(Array.isArray(snapshot.transactions) ? snapshot.transactions : []),
    reserveMovements: Array.isArray(snapshot.reserveMovements) ? snapshot.reserveMovements : [],
    loans: Array.isArray(snapshot.loans) ? snapshot.loans : [],
    fixedExpenses: Array.isArray(snapshot.fixedExpenses) ? snapshot.fixedExpenses.filter(validFixedExpense) : [],
    monthlyBudget: validMonthlyBudget(snapshot.monthlyBudget) ? mergeMonthlyBudgets(snapshot.monthlyBudget) : undefined,
    deletions: {
      transactions: snapshot.deletions?.transactions ?? {},
      reserveMovements: snapshot.deletions?.reserveMovements ?? {},
      loans: snapshot.deletions?.loans ?? {},
      fixedExpenses: snapshot.deletions?.fixedExpenses ?? {},
      calendarDays: snapshot.deletions?.calendarDays ?? {},
    },
    updatedAt: snapshot.updatedAt ?? Date.now(),
    futureSavings: validFutureSavingsPlan(snapshot.futureSavings) ? snapshot.futureSavings : undefined,
    transactionDraft: validTransactionDraftRecord(snapshot.transactionDraft) ? snapshot.transactionDraft : undefined,
    calendarDays: Array.isArray(snapshot.calendarDays) ? snapshot.calendarDays.filter(validCalendarDay) : [],
    calendarSettings: validCalendarSettings(snapshot.calendarSettings) ? snapshot.calendarSettings : undefined,
  }
}

function mergeDeletionLogs(first?: DeletionLog, second?: DeletionLog): DeletionLog {
  const merged = emptyDeletions()
  for (const key of ['transactions', 'reserveMovements', 'loans', 'fixedExpenses', 'calendarDays'] as const) {
    for (const [id, deletedAt] of Object.entries({ ...(first?.[key] ?? {}), ...(second?.[key] ?? {}) })) {
      merged[key][id] = Math.max(first?.[key]?.[id] ?? 0, second?.[key]?.[id] ?? 0, deletedAt)
    }
  }
  return merged
}

function itemVersion(item: { createdAt: number, updatedAt?: number }): number {
  return item.updatedAt ?? item.createdAt
}

function mergeCollection<T extends { id: string, createdAt: number, updatedAt?: number }>(first: T[], second: T[], deletions: Record<string, number>): T[] {
  const items = new Map<string, T>()
  for (const item of [...first, ...second]) {
    const current = items.get(item.id)
    if (!current || itemVersion(item) > itemVersion(current)) items.set(item.id, item)
  }
  return [...items.values()]
    .filter((item) => (deletions[item.id] ?? 0) < itemVersion(item))
    .sort((a, b) => b.createdAt - a.createdAt)
}

function mergeSnapshots(first: CloudSnapshot, second: CloudSnapshot): CloudSnapshot {
  const deletions = mergeDeletionLogs(first.deletions, second.deletions)
  return {
    transactions: mergeCollection(first.transactions, second.transactions, deletions.transactions),
    reserveMovements: mergeCollection(first.reserveMovements, second.reserveMovements, deletions.reserveMovements),
    loans: mergeCollection(first.loans, second.loans, deletions.loans),
    fixedExpenses: mergeCollection(first.fixedExpenses, second.fixedExpenses, deletions.fixedExpenses),
    monthlyBudget: mergeMonthlyBudgets(first.monthlyBudget, second.monthlyBudget),
    deletions,
    updatedAt: Math.max(first.updatedAt, second.updatedAt, Date.now()),
    futureSavings: (second.futureSavings?.updatedAt ?? -1) > (first.futureSavings?.updatedAt ?? -1) ? second.futureSavings : first.futureSavings,
    transactionDraft: (second.transactionDraft?.updatedAt ?? -1) > (first.transactionDraft?.updatedAt ?? -1) ? second.transactionDraft : first.transactionDraft,
    calendarDays: mergeCalendarDays(first.calendarDays ?? [], second.calendarDays ?? [], deletions.calendarDays),
    calendarSettings: (second.calendarSettings?.updatedAt ?? -1) > (first.calendarSettings?.updatedAt ?? -1) ? second.calendarSettings : first.calendarSettings,
  }
}

function loadDeletions(): DeletionLog {
  try {
    const saved = localStorage.getItem(DELETIONS_KEY)
    return saved ? mergeDeletionLogs(emptyDeletions(), JSON.parse(saved) as DeletionLog) : emptyDeletions()
  } catch {
    return emptyDeletions()
  }
}

function localSnapshot(): CloudSnapshot {
  return {
    transactions: loadTransactions(),
    reserveMovements: loadReserveMovements(),
    loans: loadLoans(),
    fixedExpenses: loadFixedExpenses(),
    monthlyBudget: loadMonthlyBudget(),
    deletions: loadDeletions(),
    updatedAt: Date.now(),
    futureSavings: loadFutureSavingsPlan() ?? undefined,
    transactionDraft: loadTransactionDraftRecord() ?? undefined,
    calendarDays: loadCalendarDays(),
    calendarSettings: loadCalendarSettings(),
  }
}

function saveSnapshotLocally(snapshot: CloudSnapshot): void {
  const monthlyBudget = mergeMonthlyBudgets(loadMonthlyBudget(), snapshot.monthlyBudget)
  saveTransactions(snapshot.transactions)
  saveReserveMovements(snapshot.reserveMovements)
  saveLoans(snapshot.loans ?? [])
  saveFixedExpenses(snapshot.fixedExpenses ?? [])
  localStorage.setItem(DELETIONS_KEY, JSON.stringify(snapshot.deletions ?? emptyDeletions()))
  if (snapshot.futureSavings) localStorage.setItem(FUTURE_SAVINGS_KEY, JSON.stringify(snapshot.futureSavings))
  if (snapshot.transactionDraft) localStorage.setItem(TRANSACTION_DRAFT_KEY, JSON.stringify(snapshot.transactionDraft))
  localStorage.setItem(MONTHLY_BUDGET_KEY, JSON.stringify(monthlyBudget))
  localStorage.setItem(CALENDAR_DAYS_KEY, JSON.stringify(snapshot.calendarDays ?? []))
  if (snapshot.calendarSettings) localStorage.setItem(CALENDAR_SETTINGS_KEY, JSON.stringify(snapshot.calendarSettings))
}

function sessionCredentials(): { token: string, encryptionKey: string } | null {
  const token = sessionStorage.getItem(SESSION_TOKEN_KEY)
  const encryptionKey = sessionStorage.getItem(SESSION_ENCRYPTION_KEY)
  return token && encryptionKey ? { token, encryptionKey } : null
}

async function saveEncryptedSnapshot(snapshot: CloudSnapshot, token: string, encryptionKey: string, expectedRevision: number): Promise<void> {
  const plaintextBytes = new TextEncoder().encode(JSON.stringify(snapshot)).byteLength
  const cloudSnapshot = plaintextBytes > MAX_CLOUD_PLAINTEXT_BYTES ? withoutSnapshotImages(snapshot) : snapshot
  const payload = await encryptSnapshot(cloudSnapshot, encryptionKey)
  await callSync({ action: 'save', payload, expectedRevision }, token)
}

async function synchronizeSnapshot(seed: CloudSnapshot, token: string, encryptionKey: string): Promise<CloudSnapshot> {
  let snapshot = normalizeSnapshot(seed)
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const cloud = await callSync({ action: 'load' }, token)
    if (cloud.found && cloud.payload) {
      snapshot = mergeSnapshots(snapshot, normalizeSnapshot(await decryptSnapshot(cloud.payload, encryptionKey)))
    }
    try {
      await saveEncryptedSnapshot(snapshot, token, encryptionKey, cloud.revision ?? 0)
      saveSnapshotLocally(snapshot)
      return snapshot
    } catch (error) {
      if (!(error instanceof SyncConflictError)) throw error
    }
  }
  throw new SyncUnavailableError('Koru detectó demasiados cambios simultáneos. Vuelve a intentarlo.')
}

function recordMissingIds<T extends { id: string }>(previous: T[], next: T[], deletions: Record<string, number>, deletedAt: number) {
  const nextIds = new Set(next.map((item) => item.id))
  for (const item of previous) {
    if (!nextIds.has(item.id)) deletions[item.id] = Math.max(deletions[item.id] ?? 0, deletedAt)
  }
}

export async function authenticateAndSync(password: string): Promise<CloudSnapshot> {
  const encryptionKey = await deriveEncryptionKey(password)
  let login: SyncResponse
  try {
    login = await callSync({ action: 'login', password })
  } catch (error) {
    if (error instanceof SyncUnavailableError && await hashPassword(password) === LOCAL_PASSWORD_HASH) {
      sessionStorage.setItem(SESSION_TOKEN_KEY, OFFLINE_SESSION)
      sessionStorage.setItem(SESSION_ENCRYPTION_KEY, encryptionKey)
      return localSnapshot()
    }
    throw error
  }
  if (!login.token) throw new SyncUnavailableError('Koru no devolvió una sesión válida.')

  sessionStorage.setItem(SESSION_TOKEN_KEY, login.token)
  sessionStorage.setItem(SESSION_ENCRYPTION_KEY, encryptionKey)

  try {
    const snapshot = await synchronizeSnapshot(localSnapshot(), login.token, encryptionKey)
    return snapshot
  } catch (error) {
    if (error instanceof SyncUnavailableError && await hashPassword(password) === LOCAL_PASSWORD_HASH) {
      sessionStorage.setItem(SESSION_TOKEN_KEY, OFFLINE_SESSION)
      sessionStorage.setItem(SESSION_ENCRYPTION_KEY, encryptionKey)
      return localSnapshot()
    }
    closeSession()
    throw error
  }
}

export async function syncFromCloud(): Promise<CloudSnapshot | null> {
  const credentials = sessionCredentials()
  if (!credentials) return null
  if (credentials.token === OFFLINE_SESSION) throw new SyncUnavailableError('Sincronización pendiente.')
  return synchronizeSnapshot(localSnapshot(), credentials.token, credentials.encryptionKey)
}

export function syncToCloud({ transactions, reserveMovements, loans, futureSavings, transactionDraft, fixedExpenses, monthlyBudget, calendarDays, calendarSettings, calendarDeletions = [] }: SyncState): Promise<void> {
  const previous = localSnapshot()
  const now = Date.now()
  const deletions = mergeDeletionLogs(previous.deletions, emptyDeletions())
  recordMissingIds(previous.transactions, transactions, deletions.transactions, now)
  recordMissingIds(previous.reserveMovements, reserveMovements, deletions.reserveMovements, now)
  recordMissingIds(previous.loans, loans, deletions.loans, now)
  recordMissingIds(previous.fixedExpenses, fixedExpenses, deletions.fixedExpenses, now)
  for (const id of calendarDeletions) deletions.calendarDays[id] = Math.max(deletions.calendarDays[id] ?? 0, now)
  const snapshot: CloudSnapshot = { transactions: compactTransactions(transactions), reserveMovements, loans, fixedExpenses, deletions, updatedAt: now, futureSavings: futureSavings ?? undefined, transactionDraft: transactionDraft ?? undefined, monthlyBudget: mergeMonthlyBudgets(previous.monthlyBudget, monthlyBudget), calendarDays, calendarSettings }
  saveSnapshotLocally(snapshot)

  const credentials = sessionCredentials()
  if (!credentials) return Promise.reject(new SyncUnavailableError('La sesión ha caducado.'))
  if (credentials.token === OFFLINE_SESSION) return Promise.reject(new SyncUnavailableError('Sincronización pendiente.'))

  syncQueue = syncQueue
    .catch(() => undefined)
    .then(() => synchronizeSnapshot(snapshot, credentials.token, credentials.encryptionKey).then(() => undefined))
  return syncQueue
}

export async function requestPersistentStorage(): Promise<void> {
  try {
    if (navigator.storage?.persist) await navigator.storage.persist()
  } catch {
    // The local cache still works when persistence is declined.
  }
}

export function isSessionOpen(): boolean {
  return sessionCredentials() !== null
}

export function getCloudSessionToken(): string | null {
  const token = sessionStorage.getItem(SESSION_TOKEN_KEY)
  return token && token !== OFFLINE_SESSION ? token : null
}

export function closeSession(): void {
  sessionStorage.removeItem(SESSION_TOKEN_KEY)
  sessionStorage.removeItem(SESSION_ENCRYPTION_KEY)
}

export function loadTransactions(): Transaction[] {
  try {
    const saved = localStorage.getItem(TRANSACTIONS_KEY)
    if (!saved) return []
    const parsed: unknown = JSON.parse(saved)
    return Array.isArray(parsed) ? (parsed as Transaction[]) : []
  } catch {
    return []
  }
}

export function saveTransactions(transactions: Transaction[]): void {
  localStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(compactTransactions(transactions)))
}

function compactTransactions(transactions: Transaction[]): Transaction[] {
  return transactions.map((transaction) => transaction.purchaseBatch ? {
    ...transaction,
    purchaseBatch: buildPurchaseBatch(getPurchaseBatchSources(transaction.purchaseBatch)) ?? undefined,
  } : transaction)
}

function validTransactionDraftRecord(value: unknown): value is TransactionFormDraftRecord {
  if (!value || typeof value !== 'object') return false
  const record = value as TransactionFormDraftRecord
  return Number.isFinite(record.updatedAt) && (record.cleared === true || Boolean(record.data?.draft))
}

function withoutTransactionImages(transaction: Transaction): Transaction {
  const receipt = transaction.receipt
    ? { merchant: transaction.receipt.merchant, total: transaction.receipt.total, items: transaction.receipt.items.map((item) => ({ ...item })) }
    : undefined
  return {
    ...transaction,
    receipt,
    photos: undefined,
    purchaseBatch: transaction.purchaseBatch ? withoutPurchaseBatchImages(transaction.purchaseBatch) ?? undefined : undefined,
  }
}

function withoutSnapshotImages(snapshot: CloudSnapshot): CloudSnapshot {
  return { ...snapshot, transactions: snapshot.transactions.map(withoutTransactionImages) }
}

export function loadTransactionDraftRecord(): TransactionFormDraftRecord | null {
  try {
    const saved = JSON.parse(localStorage.getItem(TRANSACTION_DRAFT_KEY) ?? 'null')
    return validTransactionDraftRecord(saved) ? saved : null
  } catch {
    return null
  }
}

export function saveTransactionDraftRecord(record: TransactionFormDraftRecord): void {
  localStorage.setItem(TRANSACTION_DRAFT_KEY, JSON.stringify(record))
}

export function loadFutureSavingsPlan(): FutureSavingsPlan | null {
  try {
    const saved = JSON.parse(localStorage.getItem(FUTURE_SAVINGS_KEY) ?? 'null')
    return validFutureSavingsPlan(saved) ? saved : null
  } catch {
    return null
  }
}

export function loadReserveMovements(): ReserveMovement[] {
  try {
    const saved = localStorage.getItem(RESERVES_KEY)
    if (!saved) return []
    const parsed: unknown = JSON.parse(saved)
    return Array.isArray(parsed) ? (parsed as ReserveMovement[]) : []
  } catch {
    return []
  }
}

export function saveReserveMovements(movements: ReserveMovement[]): void {
  localStorage.setItem(RESERVES_KEY, JSON.stringify(movements))
}

export function loadLoans(): Loan[] {
  try {
    const saved = localStorage.getItem(LOANS_KEY)
    if (!saved) return []
    const parsed: unknown = JSON.parse(saved)
    return Array.isArray(parsed) ? (parsed as Loan[]) : []
  } catch {
    return []
  }
}

export function saveLoans(loans: Loan[]): void {
  localStorage.setItem(LOANS_KEY, JSON.stringify(loans))
}

export function loadFixedExpenses(): FixedExpense[] {
  try {
    const saved = JSON.parse(localStorage.getItem(FIXED_EXPENSES_KEY) ?? '[]') as unknown
    return Array.isArray(saved) ? saved.filter(validFixedExpense) : []
  } catch {
    return []
  }
}

export function loadMonthlyBudget(): MonthlyBudget {
  try {
    const budget: unknown = JSON.parse(localStorage.getItem(MONTHLY_BUDGET_KEY) ?? 'null')
    return validMonthlyBudget(budget) ? budget : { incomes: [] }
  } catch {
    return { incomes: [] }
  }
}

export function saveFixedExpenses(expenses: FixedExpense[]): void {
  localStorage.setItem(FIXED_EXPENSES_KEY, JSON.stringify(expenses.filter(validFixedExpense)))
}

export function loadCalendarDays(): CalendarDay[] {
  try {
    const saved = JSON.parse(localStorage.getItem(CALENDAR_DAYS_KEY) ?? '[]') as unknown
    return Array.isArray(saved) ? saved.filter(validCalendarDay) : []
  } catch {
    return []
  }
}

export function loadCalendarSettings(): CalendarSettings {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(CALENDAR_SETTINGS_KEY) ?? 'null')
    return validCalendarSettings(saved) ? saved : DEFAULT_CALENDAR_SETTINGS
  } catch {
    return DEFAULT_CALENDAR_SETTINGS
  }
}
