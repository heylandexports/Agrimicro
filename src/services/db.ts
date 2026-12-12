import { isFirebaseConfigured } from '../lib/firebase'
import type { DataMode } from '../types'

/**
 * One data-access layer for the whole app.
 *
 * ┌ configured Firebase → Cloud Firestore (real persistence, real rules)
 * └ no Firebase config  → DEMO store (browser-local)
 *
 * Every page talks to this module and never to a database SDK directly, so
 * enabling Firebase is purely a matter of adding .env.local credentials.
 *
 * DEMO MODE IS NOT PRODUCTION PERSISTENCE. It exists so the finished product
 * can be reviewed without credentials; it is plainly labelled everywhere it
 * shows up in the UI, and the credentials in the DataSourceBanner say so.
 */

export const dataMode: DataMode = isFirebaseConfigured ? 'firebase' : 'demo'

const NS = 'agrigrow.demo.v1'

export type WhereOp = '==' | '!=' | 'in' | 'array-contains' | '>' | '>=' | '<' | '<='
export type WhereClause = [field: string, op: WhereOp, value: unknown]

export interface QueryOptions {
  where?: WhereClause[]
  orderBy?: Array<[field: string, dir: 'asc' | 'desc']>
  limitTo?: number
}

/* ==========================================================================
   DEMO STORE — browser-local, clearly labelled, used only without Firebase
   ========================================================================== */

const memoryFallback: Record<string, unknown[]> = {}

function demoRead<T>(collectionName: string): T[] {
  try {
    const raw = window.localStorage.getItem(`${NS}.${collectionName}`)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as T[]) : []
  } catch {
    return (memoryFallback[collectionName] as T[]) ?? []
  }
}

function demoWrite<T>(collectionName: string, rows: T[]): void {
  memoryFallback[collectionName] = rows as unknown[]
  try {
    window.localStorage.setItem(`${NS}.${collectionName}`, JSON.stringify(rows))
  } catch (error) {
    // Quota exceeded (large base64 images): keep working in memory for the
    // session and tell the developer rather than losing the whole page.
    console.warn('[AgriGrow demo store] localStorage write failed, using memory only:', error)
  }
}

export function newId(prefix = ''): string {
  const rand =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 12) + Date.now().toString(36)
  return prefix ? `${prefix}_${rand}` : rand
}

/** A demo row matches by its own id, or by uid (the seeded user doc has no id). */
function rowMatchesId(row: Record<string, unknown>, id: string): boolean {
  return row.id === id || row.uid === id
}

function compareValues(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return String(a ?? '').localeCompare(String(b ?? ''))
}

function matches(row: Record<string, unknown>, clause: WhereClause): boolean {
  const [field, op, value] = clause
  const actual = field.split('.').reduce<unknown>((acc, part) => {
    if (acc && typeof acc === 'object') return (acc as Record<string, unknown>)[part]
    return undefined
  }, row)

  switch (op) {
    case '==':
      return actual === value
    case '!=':
      return actual !== value
    case 'in':
      return Array.isArray(value) && value.includes(actual)
    case 'array-contains':
      return Array.isArray(actual) && actual.includes(value)
    case '>':
      return compareValues(actual, value) > 0
    case '>=':
      return compareValues(actual, value) >= 0
    case '<':
      return compareValues(actual, value) < 0
    case '<=':
      return compareValues(actual, value) <= 0
    default:
      return false
  }
}

function applyQuery<T>(rows: T[], options: QueryOptions = {}): T[] {
  let out = [...rows]
  for (const clause of options.where ?? []) {
    out = out.filter((row) => matches(row as Record<string, unknown>, clause))
  }
  const orders = options.orderBy ?? []
  if (orders.length) {
    out.sort((left, right) => {
      for (const [field, dir] of orders) {
        const a = (left as Record<string, unknown>)[field]
        const b = (right as Record<string, unknown>)[field]
        const delta = compareValues(a, b)
        if (delta !== 0) return dir === 'asc' ? delta : -delta
      }
      return 0
    })
  }
  if (options.limitTo && options.limitTo > 0) out = out.slice(0, options.limitTo)
  return out
}

/* ==========================================================================
   Firestore adapter (loaded lazily so demo mode ships no Firestore code path)
   ========================================================================== */

async function fsDb() {
  const { db } = await import('../lib/firebase')
  if (!db) throw new Error('Firestore is not initialised — check your Firebase config.')
  const api = await import('firebase/firestore')
  return { db, api }
}

/* ==========================================================================
   Public API
   ========================================================================== */

export async function listDocs<T>(collectionName: string, options: QueryOptions = {}): Promise<T[]> {
  if (dataMode === 'demo') {
    return applyQuery(demoRead<T>(collectionName), options)
  }
  const { db, api } = await fsDb()
  // Only the first equality clause is pushed to Firestore, so no composite
  // index is required; ordering/limits are applied after the fetch. Swap in
  // server-side orderBy/limit for very large collections (see README).
  const equality = (options.where ?? []).find(([, op]) => op === '==')
  const base = api.collection(db, collectionName)
  const snap = (await api.getDocs(
    equality
      ? api.query(base, api.where(equality[0], '==', equality[2] as never))
      : base,
  )) as unknown as { docs: Array<{ id: string; data: () => Record<string, unknown> }> }
  const rows = snap.docs.map((doc) => ({ ...doc.data(), id: doc.id })) as unknown as T[]
  return applyQuery(rows, { ...options, where: equality ? [] : options.where })
}

export async function getDocById<T>(collectionName: string, id: string): Promise<T | null> {
  if (dataMode === 'demo') {
    const rows = demoRead<T & { id: string }>(collectionName)
    return (rows.find((row) => rowMatchesId(row as Record<string, unknown>, id)) as T) ?? null
  }
  const { db, api } = await fsDb()
  const snap = await api.getDoc(api.doc(db, collectionName, id))
  if (!snap.exists()) return null
  return { ...(snap.data() as Record<string, unknown>), id: snap.id } as T
}

export async function createDoc<T extends { id: string }>(
  collectionName: string,
  data: T,
): Promise<T> {
  if (dataMode === 'demo') {
    const rows = demoRead<T>(collectionName)
    demoWrite(collectionName, [data, ...rows])
    return data
  }
  const { db, api } = await fsDb()
  const { id, ...rest } = data
  await api.setDoc(api.doc(db, collectionName, id), rest as Record<string, unknown>)
  return data
}

export async function updateDocById<T>(
  collectionName: string,
  id: string,
  patch: Partial<T>,
): Promise<void> {
  if (dataMode === 'demo') {
    const rows = demoRead<Record<string, unknown>>(collectionName)
    demoWrite(
      collectionName,
      rows.map((row) => (rowMatchesId(row, id) ? { ...row, ...(patch as Record<string, unknown>) } : row)),
    )
    return
  }
  const { db, api } = await fsDb()
  await api.updateDoc(api.doc(db, collectionName, id), patch as Record<string, unknown>)
}

export async function deleteDocById(collectionName: string, id: string): Promise<void> {
  if (dataMode === 'demo') {
    const rows = demoRead<{ id: string }>(collectionName)
    demoWrite(
      collectionName,
      rows.filter((row) => !rowMatchesId(row as Record<string, unknown>, id)),
    )
    return
  }
  const { db, api } = await fsDb()
  await api.deleteDoc(api.doc(db, collectionName, id))
}

/** Replace a whole document — used by profile saves. */
export async function setDocById<T extends { id: string }>(
  collectionName: string,
  id: string,
  data: T,
): Promise<void> {
  if (dataMode === 'demo') {
    const rows = demoRead<T>(collectionName)
    const exists = rows.some((row) => rowMatchesId(row as Record<string, unknown>, id))
    demoWrite(
      collectionName,
      exists
        ? rows.map((row) => (rowMatchesId(row as Record<string, unknown>, id) ? data : row))
        : [data, ...rows],
    )
    return
  }
  const { db, api } = await fsDb()
  const { id: _ignored, ...rest } = data
  await api.setDoc(api.doc(db, collectionName, id), rest as Record<string, unknown>, { merge: true })
}

/* ==========================================================================
   Demo bootstrap
   ========================================================================== */

let seedPromise: Promise<void> | null = null

/** Seeds the demo store once (no-op when Firebase is configured). */
export function ensureDemoSeed(): Promise<void> {
  if (dataMode === 'firebase') return Promise.resolve()
  if (seedPromise) return seedPromise
  seedPromise = (async () => {
    const already = window.localStorage.getItem(`${NS}.seeded`)
    if (already === 'yes') return
    const { buildDemoSeed } = await import('./demoSeed')
    const seed = buildDemoSeed()
    for (const [collectionName, rows] of Object.entries(seed)) {
      demoWrite(collectionName, rows)
    }
    try {
      window.localStorage.setItem(`${NS}.seeded`, 'yes')
    } catch {
      /* memory-only session is fine */
    }
  })()
  return seedPromise
}

/** DEV/demo helper used by Settings → "Reset demo data". */
export function resetDemoData(): void {
  const keys: string[] = []
  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index)
    if (key && key.startsWith(NS)) keys.push(key)
  }
  keys.forEach((key) => window.localStorage.removeItem(key))
  seedPromise = null
}
