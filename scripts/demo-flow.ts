/**
 * Demo-store integration test (no Firebase project, no browser).
 *
 * Runs the real service layer against an in-memory localStorage: seeds the demo
 * farm, signs in, reads the profile, runs a product create/update/delete cycle,
 * generates a price prediction and a demand forecast, matches government
 * schemes, and registers a brand-new account. It is the same code the browser
 * runs in demo mode, so a green run means the data seam is genuinely working.
 *
 * Run with: npm run flow
 */

import type { Order, Product } from '../src/types'

class MemoryStorage {
  private map = new Map<string, string>()
  get length(): number {
    return this.map.size
  }
  key(index: number): string | null {
    return Array.from(this.map.keys())[index] ?? null
  }
  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null
  }
  setItem(key: string, value: string): void {
    this.map.set(key, String(value))
  }
  removeItem(key: string): void {
    this.map.delete(key)
  }
  clear(): void {
    this.map.clear()
  }
}

const storage = new MemoryStorage()
;(globalThis as unknown as { window: unknown }).window = {
  localStorage: storage,
  location: { origin: 'http://localhost:5173', href: 'http://localhost:5173/' },
}

const results: string[] = []
function check(name: string, condition: boolean, detail = ''): void {
  if (!condition) throw new Error(`${name}${detail ? ` — ${detail}` : ''}`)
  results.push(name)
}

async function main(): Promise<void> {
  const db = await import('../src/services/db')
  const { authService, DEMO_CREDENTIALS } = await import('../src/services/auth')
  const { computeFairPrice } = await import('../src/services/pricing')
  const { buildForecast } = await import('../src/services/demand')
  const { matchSchemes, matchInputFromProfile } = await import('../src/services/schemes')
  const { loadReferenceCollection, seedReferenceLibrary, REFERENCE_COLLECTIONS } = await import(
    '../src/services/reference'
  )

  check('runs in demo mode without Firebase config', db.dataMode === 'demo', `got ${db.dataMode}`)

  await db.ensureDemoSeed()
  authService.ensureDemoAccount()

  const uid = await authService.signIn(DEMO_CREDENTIALS.email, DEMO_CREDENTIALS.password)
  check('demo farmer can sign in', Boolean(uid), `uid=${uid}`)

  const user = await db.getDocById<{ uid: string; fullName: string; farmerId: string }>('users', uid)
  check('signed-in user document is readable', Boolean(user && user.uid === uid), JSON.stringify(user))

  const profile = await db.getDocById<{
    fullName: string
    mainCrops: string[]
    farmLocation: { district: string; state: string }
    farmSizeAcres: number | null
  }>('farmerProfiles', uid)
  check('farmer profile is readable', Boolean(profile?.fullName), JSON.stringify(profile?.fullName))
  check('profile carries the seeded district', profile?.farmLocation?.district === 'Thanjavur')

  const products = await db.listDocs<{ id: string; farmerId: string; name: string }>('products', {
    where: [['farmerId', '==', uid]],
  })
  check('seeded products belong to the farmer', products.length > 0 && products.every((row) => row.farmerId === uid))

  // ---- product lifecycle ----
  const now = Date.now()
  const created = await db.createDoc<{
    id: string
    farmerId: string
    name: string
    quantityAvailable: number
    createdAt: number
    updatedAt: number
  }>('products', {
    id: db.newId('prd'),
    farmerId: uid,
    name: 'Flow-test tomato',
    quantityAvailable: 10,
    createdAt: now,
    updatedAt: now,
  })
  const afterCreate = await db.getDocById<{ name: string }>('products', created.id)
  check('product create is persisted', afterCreate?.name === 'Flow-test tomato')

  await db.updateDocById('products', created.id, { quantityAvailable: 42, updatedAt: Date.now() })
  const afterUpdate = await db.getDocById<{ quantityAvailable: number }>('products', created.id)
  check('product update is persisted', afterUpdate?.quantityAvailable === 42, JSON.stringify(afterUpdate))

  await db.deleteDocById('products', created.id)
  const afterDelete = await db.getDocById('products', created.id)
  check('product delete removes the document', afterDelete === null)

  // ---- pricing ----
  const price = computeFairPrice({
    crop: 'Tomato',
    district: 'Thanjavur',
    state: 'Tamil Nadu',
    quality: 'Grade A',
    variety: 'PKM-1',
    quantity: 200,
    unit: 'kg',
  })
  const p = price.prediction
  check('fair price returns a valid range', p.minPrice < p.recommendedPrice && p.recommendedPrice < p.maxPrice,
    `${p.minPrice} / ${p.recommendedPrice} / ${p.maxPrice}`)
  check('fair price is labelled indicative', p.isIndicative === true)
  check('fair price history has history and forecast points',
    p.history.filter((point) => point.kind === 'historical').length === 12 &&
      p.history.filter((point) => point.kind === 'forecast').length === 3)

  // ---- demand ----
  const orders = await db.listDocs<{
    id: string
    farmerId: string
    status: string
    createdAt: number
    productName: string
    quantity: number
  }>('orders', { where: [['farmerId', '==', uid]] })
  check('seeded orders are readable', orders.length > 0)

  const forecast = buildForecast({
    farmerId: uid,
    district: 'Thanjavur',
    orders: orders as never,
    mainCrops: profile?.mainCrops ?? [],
  })
  check('demand forecast produces rows', forecast.rows.length > 0)
  check('demand forecast is labelled indicative', forecast.isIndicative === true)

  // ---- dashboard stock stepper + points (the redesigned dashboard) ----
  const { computePoints } = await import('../src/lib/points')
  const { availabilityForQuantity, produceEmoji, stockLevel } = await import('../src/lib/produce')
  const { csvToRecords, parseCsv } = await import('../src/lib/csv')

  check('150 kg reads as In Stock', stockLevel({ quantityAvailable: 150, availability: 'available' }) === 'in')
  check('5 kg reads as Low Stock', stockLevel({ quantityAvailable: 5, availability: 'available' }) === 'low')
  check('0 kg reads as Out of Stock', stockLevel({ quantityAvailable: 0, availability: 'available' }) === 'out')
  check(
    'a sold-out listing reads as Out of Stock even with quantity left',
    stockLevel({ quantityAvailable: 20, availability: 'sold-out' }) === 'out',
  )

  check('emptying stock marks the listing sold out', availabilityForQuantity(0, 'available') === 'sold-out')
  check(
    'restocking a sold-out listing makes it available again',
    availabilityForQuantity(10, 'sold-out') === 'available',
  )
  check(
    'restocking a paused listing keeps it paused',
    availabilityForQuantity(10, 'unavailable') === 'unavailable',
  )

  const stepper = await db.createDoc<{
    id: string
    farmerId: string
    quantityAvailable: number
    availability: string
    createdAt: number
    updatedAt: number
  }>('products', {
    id: db.newId('prd'),
    farmerId: uid,
    name: 'Stepper test',
    quantityAvailable: 150,
    availability: 'available',
    createdAt: Date.now(),
    updatedAt: Date.now(),
  })
  const plus10 = Math.max(0, stepper.quantityAvailable + 10)
  await db.updateDocById('products', stepper.id, {
    quantityAvailable: plus10,
    availability: availabilityForQuantity(plus10, 'available'),
    updatedAt: Date.now(),
  })
  const steppedUp = await db.getDocById<{ quantityAvailable: number }>('products', stepper.id)
  check('Stock (+10) persists the new quantity', steppedUp?.quantityAvailable === 160, JSON.stringify(steppedUp))

  await db.updateDocById('products', stepper.id, {
    quantityAvailable: 0,
    availability: availabilityForQuantity(0, 'available'),
    updatedAt: Date.now(),
  })
  const emptied = await db.getDocById<{ availability: string }>('products', stepper.id)
  check('stock reaching zero flips availability to sold-out', emptied?.availability === 'sold-out')
  await db.deleteDocById('products', stepper.id)

  check(
    'produce emoji matches the listed crops',
    produceEmoji({ name: 'Organic Tomatoes', variety: '', category: 'Vegetables' }) === '🍅' &&
      produceEmoji({ name: 'Fresh Spinach', variety: '', category: 'Vegetables' }) === '🥬' &&
      produceEmoji({ name: 'Sweet Corn', variety: '', category: 'Grains' }) === '🌽' &&
      produceEmoji({ name: 'Carrots', variety: '', category: 'Vegetables' }) === '🥕',
  )

  const pointProducts = await db.listDocs<Product>('products', { where: [['farmerId', '==', uid]] })
  const pointOrders = await db.listDocs<Order>('orders', { where: [['farmerId', '==', uid]] })
  const pointProfile = await db.getDocById<{ profileCompletion: number }>('farmerProfiles', uid)
  const points = computePoints({
    products: pointProducts,
    orders: pointOrders,
    profile: pointProfile as unknown as Parameters<typeof computePoints>[0]['profile'],
  })
  const expectedPoints =
    pointProducts.filter((row) => row.availability === 'available').length * 10 +
    pointOrders.filter((row) => row.status === 'delivered').length * 50 +
    Math.round(pointProfile?.profileCompletion ?? 0) * 2
  check(
    'points equal the activity they are derived from',
    points.total === expectedPoints,
    `${points.total} vs expected ${expectedPoints}`,
  )
  check(
    'points level and progress stay in range',
    points.level >= 1 && points.progressPct >= 0 && points.progressPct <= 100,
  )
  check('points into level plus remaining equals one level', points.intoLevel + points.toNextLevel === 250)

  const sampleCsv = '\uFEFFname,quantity,price,unit\r\n"Tomato, local",150,45,kg\r\nFresh Spinach,80,30,kg\r\n'
  const parsedCsv = csvToRecords(sampleCsv)
  check(
    'CSV parser keeps a quoted comma inside one cell and drops blank lines',
    parsedCsv.length === 2 && parsedCsv[0]?.name === 'Tomato, local',
    JSON.stringify(parsedCsv),
  )
  check('CSV parser strips the Excel BOM from the first header', parseCsv(sampleCsv)[0]?.[0] === 'name')

  // ---- schemes ----
  const schemes = await loadReferenceCollection<Parameters<typeof matchSchemes>[0][number]>('governmentSchemes')
  check('scheme reference set loads', schemes.rows.length >= 5, `${schemes.rows.length} rows, source=${schemes.source}`)
  const matches = matchSchemes(schemes.rows, matchInputFromProfile(profile as never))
  check('scheme matcher returns scored results', matches.length === schemes.rows.length && matches[0].matchScore >= 0)

  // ---- reference library seeding (Admin console action) ----
  // Simulate a fresh Firebase project: curated collections start empty.
  for (const collectionName of REFERENCE_COLLECTIONS) {
    for (const row of await db.listDocs<{ id: string }>(collectionName)) {
      await db.deleteDocById(collectionName, row.id)
    }
  }
  check('reference collections can start empty', (await db.listDocs('governmentSchemes')).length === 0)

  const seeded = await seedReferenceLibrary()
  check(
    'seeding writes every curated collection',
    seeded.length === REFERENCE_COLLECTIONS.length && seeded.every((result) => result.added > 0),
    JSON.stringify(seeded),
  )

  const reseeded = await seedReferenceLibrary()
  check(
    'seeding is idempotent — a second run adds nothing',
    reseeded.every((result) => result.added === 0 && result.skipped > 0),
    JSON.stringify(reseeded),
  )

  const reseededSchemes = await loadReferenceCollection<{ id: string }>('governmentSchemes')
  check(
    'seeded records read back through the reference loader',
    reseededSchemes.rows.length > 0 && reseededSchemes.source === 'demo',
    `source=${reseededSchemes.source}`,
  )

  // ---- notifications ----
  const notification = await db.createDoc<{ id: string; userId: string; read: boolean }>('notifications', {
    id: db.newId('ntf'),
    userId: uid,
    read: false,
  })
  await db.updateDocById('notifications', notification.id, { read: true })
  const notifications = await db.listDocs<{ id: string; read: boolean }>('notifications', {
    where: [['userId', '==', uid]],
  })
  check('notification read flag updates', notifications.find((row) => row.id === notification.id)?.read === true)

  // ---- new registration ----
  const email = `flow.test.${Date.now()}@example.com`
  const newUser = await authService.signUp({
    fullName: 'Flow Test Farmer',
    mobile: '9876543210',
    email,
    password: 'FlowTest@123',
    state: 'Tamil Nadu',
    district: 'Thanjavur',
    village: 'Test Village',
    address: '1, Test Street',
    language: 'ta',
  })
  check('sign-up creates a user document', newUser.fullName === 'Flow Test Farmer' && newUser.role === 'farmer')
  check('sign-up issues a farmer ID', /^AG-[A-Z]{2}-\d{4}$/.test(newUser.farmerId), newUser.farmerId)
  const newProfile = await db.getDocById<{ uid: string; language?: string }>('farmerProfiles', newUser.uid)
  check('sign-up provisions a farm profile', newProfile?.uid === newUser.uid)

  const sessionUid = await authService.getSignedInUid()
  check('session moves to the new account', sessionUid === newUser.uid)

  // Duplicate email must be refused.
  let duplicateRefused = false
  try {
    await authService.signUp({
      fullName: 'Duplicate',
      mobile: '9876543210',
      email,
      password: 'FlowTest@123',
      state: 'Tamil Nadu',
      district: 'Thanjavur',
      village: 'Test Village',
      address: '1, Test Street',
      language: 'en',
    })
  } catch {
    duplicateRefused = true
  }
  check('duplicate email is rejected', duplicateRefused)

  console.log(`\n${results.length} checks passed:`)
  for (const line of results) console.log(`  ✓ ${line}`)
}

main().catch((error) => {
  console.error('\nDEMO FLOW FAILED:', error)
  process.exit(1)
})
