/**
 * Deletions are recorded explicitly from the edit that made them. Diffing the
 * stored snapshot against React state instead would mark everything another
 * device synced in (and this screen never loaded) as deleted everywhere.
 */

/** Ids present before an edit and gone after it: the only ones that edit deleted. */
export function removedIds<T extends { id: string }>(before: T[], after: T[]): string[] {
  const kept = new Set(after.map((item) => item.id))
  return before.filter((item) => !kept.has(item.id)).map((item) => item.id)
}

/** Stamps each id as deleted at `deletedAt`, keeping any later stamp already logged. */
export function recordDeletions(log: Record<string, number>, ids: string[], deletedAt: number): void {
  for (const id of ids) log[id] = Math.max(log[id] ?? 0, deletedAt)
}
