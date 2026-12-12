import { buildDemoSeed } from './demoSeed'
import { dataMode, listDocs, setDocById } from './db'

/**
 * Reference datasets that are curated content rather than farmer data:
 * government schemes, vouchers and awareness articles.
 *
 * Read priority:
 *   1. Firestore (so administrators can edit every field from the Admin console)
 *   2. The bundled reference set below, clearly marked as "bundled"
 *
 * The bundled copy exists so a fresh project is not an empty shell, and so the
 * app can be reviewed with no credentials. It is never presented as freshly
 * verified government data — every scheme row carries its own lastVerified date
 * and official link, and the UI says to confirm on the official portal.
 */

let bundledCache: Record<string, unknown[]> | null = null

function bundled(collectionName: string): unknown[] {
  if (!bundledCache) bundledCache = buildDemoSeed()
  return bundledCache[collectionName] ?? []
}

export type ReferenceSource = 'firestore' | 'demo' | 'bundled'

export interface ReferenceResult<T> {
  rows: T[]
  source: ReferenceSource
}

export async function loadReferenceCollection<T>(collectionName: string): Promise<ReferenceResult<T>> {
  try {
    const rows = await listDocs<T>(collectionName)
    // Stored records are only "live" when they actually come from Firestore;
    // in demo mode they come from the browser-local store, and calling that
    // live would be exactly the kind of false claim this project avoids.
    if (rows.length > 0) return { rows, source: dataMode === 'firebase' ? 'firestore' : 'demo' }
  } catch (error) {
    console.warn(`[AgriGrow] Could not read ${collectionName}, using bundled reference set:`, error)
  }
  return { rows: bundled(collectionName) as T[], source: 'bundled' }
}

/**
 * Curated collections an administrator can seed into Firestore from the Admin
 * console. `productCategories` is deliberately not here: its values are a
 * fixed, rule-validated list and the collection only exists to carry editable
 * display names.
 */
export const REFERENCE_COLLECTIONS = ['governmentSchemes', 'vouchers', 'awarenessArticles'] as const

export type ReferenceCollection = (typeof REFERENCE_COLLECTIONS)[number]

export interface SeedResult {
  collection: string
  added: number
  skipped: number
}

/**
 * Admin action: copy the bundled reference set into Firestore.
 *
 * Only documents that do not exist yet are written, so this is safe to run
 * more than once and never overwrites an administrator's own edits. A fresh
 * Firebase project starts with none of this content, which is why the Admin
 * console exposes it as a button instead of leaving it as a README step.
 */
export async function importReferenceToFirestore(collectionName: string): Promise<SeedResult> {
  const rows = bundled(collectionName) as Array<{ id: string }>
  let existing: Array<{ id: string }> = []
  try {
    existing = await listDocs<{ id: string }>(collectionName)
  } catch (error) {
    console.warn(`[AgriGrow] Could not read ${collectionName} before seeding:`, error)
  }
  const present = new Set(existing.map((row) => row.id))
  let added = 0
  let skipped = 0
  for (const row of rows) {
    if (!row.id || present.has(row.id)) {
      skipped += 1
      continue
    }
    await setDocById(collectionName, row.id, row)
    added += 1
  }
  return { collection: collectionName, added, skipped }
}

/** Admin action: seed every curated collection, reporting what changed. */
export async function seedReferenceLibrary(): Promise<SeedResult[]> {
  const results: SeedResult[] = []
  for (const collectionName of REFERENCE_COLLECTIONS) {
    results.push(await importReferenceToFirestore(collectionName))
  }
  return results
}

export function bundledReference<T>(collectionName: string): T[] {
  return bundled(collectionName) as T[]
}
