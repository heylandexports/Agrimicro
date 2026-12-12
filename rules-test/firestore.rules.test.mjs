/**
 * AgriGrow – Firestore security rules tests.
 *
 * These assert the invariants that `firebase/firestore.rules` states in its
 * comments, using the real rules file against the Firestore emulator:
 *
 *   npm run test:rules
 *
 * Requirements: Java (the Firestore emulator is a JVM process) and
 * `firebase-tools`. `npm run test:rules` starts the emulator through
 * `firebase emulators:exec`, so no emulator needs to be running beforehand.
 *
 * Each test names the rule it pins down. If a rule is loosened or tightened,
 * the matching test here should change in the same commit.
 */

import { readFileSync } from 'node:fs'
import { after, before, beforeEach, describe, it } from 'node:test'
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing'
import { deleteDoc, doc, getDoc, setDoc, updateDoc } from 'firebase/firestore'

const FARMER_A = 'farmer-a'
const FARMER_B = 'farmer-b'
const ADMIN = 'admin-1'

let testEnv

/** Claims are what `request.auth.token.role` reads — never a document field. */
const asFarmerA = () => testEnv.authenticatedContext(FARMER_A, { role: 'farmer' }).firestore()
const asFarmerB = () => testEnv.authenticatedContext(FARMER_B, { role: 'farmer' }).firestore()
const asAdmin = () => testEnv.authenticatedContext(ADMIN, { role: 'admin' }).firestore()
const asAnonymous = () => testEnv.unauthenticatedContext().firestore()

/** Write fixture data bypassing rules, the way a Cloud Function would. */
async function seed(fn) {
  await testEnv.withSecurityRulesDisabled(async (context) => {
    await fn(context.firestore())
  })
}

const userDoc = (uid, role = 'farmer') => ({
  uid,
  farmerId: `AG-TN-0001`,
  fullName: 'Test Farmer',
  email: `${uid}@example.com`,
  mobile: '9876543210',
  role,
  createdAt: 1,
  updatedAt: 1,
})

before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: 'demo-agrigrow-rules',
    firestore: {
      rules: readFileSync('firebase/firestore.rules', 'utf8'),
      host: '127.0.0.1',
      port: 8080,
    },
  })
})

beforeEach(async () => {
  await testEnv.clearFirestore()
})

after(async () => {
  await testEnv.cleanup()
})

/* -------------------------------------------------------------------------- */
/* users — role escalation is impossible from the browser                      */
/* -------------------------------------------------------------------------- */

describe('users', () => {
  it('lets a new account create its own document as a farmer', async () => {
    await assertSucceeds(setDoc(doc(asFarmerA(), 'users', FARMER_A), userDoc(FARMER_A)))
  })

  it('refuses self-registration with the admin role', async () => {
    await assertFails(setDoc(doc(asFarmerA(), 'users', FARMER_A), userDoc(FARMER_A, 'admin')))
  })

  it('refuses creating a document for a different uid', async () => {
    await assertFails(setDoc(doc(asFarmerA(), 'users', FARMER_B), userDoc(FARMER_B)))
  })

  it('refuses a self-update that changes the role', async () => {
    await seed((db) => setDoc(doc(db, 'users', FARMER_A), userDoc(FARMER_A)))
    await assertFails(updateDoc(doc(asFarmerA(), 'users', FARMER_A), { role: 'admin' }))
  })

  it('allows a self-update that keeps the role and uid', async () => {
    await seed((db) => setDoc(doc(db, 'users', FARMER_A), userDoc(FARMER_A)))
    await assertSucceeds(updateDoc(doc(asFarmerA(), 'users', FARMER_A), { fullName: 'Renamed Farmer' }))
  })

  it('hides one farmer’s document from another farmer', async () => {
    await seed((db) => setDoc(doc(db, 'users', FARMER_A), userDoc(FARMER_A)))
    await assertFails(getDoc(doc(asFarmerB(), 'users', FARMER_A)))
    await assertSucceeds(getDoc(doc(asFarmerA(), 'users', FARMER_A)))
  })

  it('lets an administrator read any farmer document', async () => {
    await seed((db) => setDoc(doc(db, 'users', FARMER_A), userDoc(FARMER_A)))
    await assertSucceeds(getDoc(doc(asAdmin(), 'users', FARMER_A)))
  })
})

/* -------------------------------------------------------------------------- */
/* farmerProfiles — the verification badge is administrator-only               */
/* -------------------------------------------------------------------------- */

describe('farmerProfiles', () => {
  const profileDoc = (uid) => ({
    id: uid,
    uid,
    farmerId: 'AG-TN-0001',
    fullName: 'Test Farmer',
    verificationStatus: 'unverified',
    profileCompletion: 40,
    createdAt: 1,
    updatedAt: 1,
  })

  it('lets a farmer create their own unverified profile', async () => {
    await assertSucceeds(setDoc(doc(asFarmerA(), 'farmerProfiles', FARMER_A), profileDoc(FARMER_A)))
  })

  it('refuses self-verification at creation', async () => {
    await assertFails(
      setDoc(doc(asFarmerA(), 'farmerProfiles', FARMER_A), {
        ...profileDoc(FARMER_A),
        verificationStatus: 'verified',
      }),
    )
  })

  it('refuses a self-update that flips the verification badge', async () => {
    await seed((db) => setDoc(doc(db, 'farmerProfiles', FARMER_A), profileDoc(FARMER_A)))
    await assertFails(
      updateDoc(doc(asFarmerA(), 'farmerProfiles', FARMER_A), { verificationStatus: 'verified' }),
    )
  })

  it('allows an administrator to verify the profile', async () => {
    await seed((db) => setDoc(doc(db, 'farmerProfiles', FARMER_A), profileDoc(FARMER_A)))
    await assertSucceeds(
      updateDoc(doc(asAdmin(), 'farmerProfiles', FARMER_A), { verificationStatus: 'verified' }),
    )
  })
})

/* -------------------------------------------------------------------------- */
/* products — ownership is checked against the document                        */
/* -------------------------------------------------------------------------- */

describe('products', () => {
  const product = (farmerId, extra = {}) => ({
    id: 'prd-1',
    farmerId,
    name: 'Tomato',
    availability: 'available',
    quantityAvailable: 100,
    expectedPrice: 26,
    createdAt: 1,
    updatedAt: 1,
    ...extra,
  })

  it('lets a farmer create a product they own', async () => {
    await assertSucceeds(setDoc(doc(asFarmerA(), 'products', 'prd-1'), product(FARMER_A)))
  })

  it('refuses creating a product owned by another farmer', async () => {
    await assertFails(setDoc(doc(asFarmerA(), 'products', 'prd-1'), product(FARMER_B)))
  })

  it('refuses editing another farmer’s product', async () => {
    await seed((db) => setDoc(doc(db, 'products', 'prd-1'), product(FARMER_B)))
    await assertFails(updateDoc(doc(asFarmerA(), 'products', 'prd-1'), { expectedPrice: 1 }))
  })

  it('refuses deleting another farmer’s product', async () => {
    await seed((db) => setDoc(doc(db, 'products', 'prd-1'), product(FARMER_B)))
    await assertFails(deleteDoc(doc(asFarmerA(), 'products', 'prd-1')))
  })

  it('hides another farmer’s paused listing from a farmer but not from an admin', async () => {
    await seed((db) => setDoc(doc(db, 'products', 'prd-1'), product(FARMER_B, { availability: 'unavailable' })))
    await assertFails(getDoc(doc(asFarmerA(), 'products', 'prd-1')))
    await assertSucceeds(getDoc(doc(asAdmin(), 'products', 'prd-1')))
  })
})

/* -------------------------------------------------------------------------- */
/* orders — fulfilment only, never the money                                   */
/* -------------------------------------------------------------------------- */

describe('orders', () => {
  const order = (farmerId, extra = {}) => ({
    id: 'ord-1',
    farmerId,
    status: 'new',
    quantity: 50,
    pricePerUnit: 24,
    goodsAmount: 1200,
    transportCharge: 0,
    totalAmount: 1200,
    paymentStatus: 'pending',
    buyer: { name: 'Buyer', type: 'consumer' },
    timeline: [],
    createdAt: 1,
    updatedAt: 1,
    ...extra,
  })

  it('lets the farmer accept an order', async () => {
    await seed((db) => setDoc(doc(db, 'orders', 'ord-1'), order(FARMER_A)))
    await assertSucceeds(updateDoc(doc(asFarmerA(), 'orders', 'ord-1'), { status: 'accepted', updatedAt: 2 }))
  })

  it('refuses a farmer rewriting the payment status', async () => {
    await seed((db) => setDoc(doc(db, 'orders', 'ord-1'), order(FARMER_A)))
    await assertFails(updateDoc(doc(asFarmerA(), 'orders', 'ord-1'), { paymentStatus: 'paid' }))
  })

  it('refuses a farmer changing the quantity or price of an accepted order', async () => {
    await seed((db) => setDoc(doc(db, 'orders', 'ord-1'), order(FARMER_A)))
    await assertFails(updateDoc(doc(asFarmerA(), 'orders', 'ord-1'), { quantity: 500 }))
    await assertFails(updateDoc(doc(asFarmerA(), 'orders', 'ord-1'), { pricePerUnit: 1 }))
  })

  it('refuses a farmer touching another farmer’s order', async () => {
    await seed((db) => setDoc(doc(db, 'orders', 'ord-1'), order(FARMER_B)))
    await assertFails(updateDoc(doc(asFarmerA(), 'orders', 'ord-1'), { status: 'accepted' }))
  })

  it('never allows deleting an order', async () => {
    await seed((db) => setDoc(doc(db, 'orders', 'ord-1'), order(FARMER_A)))
    await assertFails(deleteDoc(doc(asFarmerA(), 'orders', 'ord-1')))
  })
})

/* -------------------------------------------------------------------------- */
/* payments — no client write path at all                                      */
/* -------------------------------------------------------------------------- */

describe('payments', () => {
  const payment = (farmerId) => ({
    id: 'pay-1',
    farmerId,
    amount: 1200,
    status: 'pending',
    createdAt: 1,
  })

  it('refuses any client write to a payment record', async () => {
    await assertFails(setDoc(doc(asFarmerA(), 'payments', 'pay-1'), payment(FARMER_A)))
    await seed((db) => setDoc(doc(db, 'payments', 'pay-1'), payment(FARMER_A)))
    await assertFails(updateDoc(doc(asFarmerA(), 'payments', 'pay-1'), { status: 'paid' }))
  })

  it('lets the farmer read their own payment record', async () => {
    await seed((db) => setDoc(doc(db, 'payments', 'pay-1'), payment(FARMER_A)))
    await assertSucceeds(getDoc(doc(asFarmerA(), 'payments', 'pay-1')))
    await assertFails(getDoc(doc(asFarmerB(), 'payments', 'pay-1')))
  })
})

/* -------------------------------------------------------------------------- */
/* emergencyRequests & disasterReports — private by default                    */
/* -------------------------------------------------------------------------- */

describe('emergencyRequests', () => {
  const request = (farmerId, extra = {}) => ({
    id: 'emg-1',
    farmerId,
    type: 'flood-damage',
    status: 'submitted',
    description: 'Paddy submerged',
    routedToAuthority: false,
    updates: [],
    createdAt: 1,
    updatedAt: 1,
    ...extra,
  })

  it('lets a farmer raise their own request', async () => {
    await assertSucceeds(setDoc(doc(asFarmerA(), 'emergencyRequests', 'emg-1'), request(FARMER_A)))
  })

  it('refuses a request that claims it reached an authority', async () => {
    await assertFails(
      setDoc(doc(asFarmerA(), 'emergencyRequests', 'emg-1'), request(FARMER_A, { routedToAuthority: true })),
    )
  })

  it('keeps the request private to its owner and to administrators', async () => {
    await seed((db) => setDoc(doc(db, 'emergencyRequests', 'emg-1'), request(FARMER_A)))
    await assertSucceeds(getDoc(doc(asFarmerA(), 'emergencyRequests', 'emg-1')))
    await assertFails(getDoc(doc(asFarmerB(), 'emergencyRequests', 'emg-1')))
    await assertSucceeds(getDoc(doc(asAdmin(), 'emergencyRequests', 'emg-1')))
  })

  it('refuses a farmer updating the status themselves', async () => {
    await seed((db) => setDoc(doc(db, 'emergencyRequests', 'emg-1'), request(FARMER_A)))
    await assertFails(updateDoc(doc(asFarmerA(), 'emergencyRequests', 'emg-1'), { status: 'resolved' }))
    await assertSucceeds(updateDoc(doc(asAdmin(), 'emergencyRequests', 'emg-1'), { status: 'resolved' }))
  })
})

/* -------------------------------------------------------------------------- */
/* notifications — recipient only                                              */
/* -------------------------------------------------------------------------- */

describe('notifications', () => {
  const notification = (userId) => ({
    id: 'ntf-1',
    userId,
    type: 'system',
    title: 'Hello',
    body: 'Body',
    read: false,
    createdAt: 1,
  })

  it('lets the recipient read their own notification and nobody else', async () => {
    await seed((db) => setDoc(doc(db, 'notifications', 'ntf-1'), notification(FARMER_A)))
    await assertSucceeds(getDoc(doc(asFarmerA(), 'notifications', 'ntf-1')))
    await assertFails(getDoc(doc(asFarmerB(), 'notifications', 'ntf-1')))
  })

  it('lets the recipient mark it read but change nothing else', async () => {
    await seed((db) => setDoc(doc(db, 'notifications', 'ntf-1'), notification(FARMER_A)))
    await assertSucceeds(updateDoc(doc(asFarmerA(), 'notifications', 'ntf-1'), { read: true }))
    await assertFails(updateDoc(doc(asFarmerA(), 'notifications', 'ntf-1'), { title: 'Rewritten' }))
  })

  it('refuses writing a notification for a different recipient', async () => {
    await assertFails(setDoc(doc(asFarmerA(), 'notifications', 'ntf-1'), notification(FARMER_B)))
  })
})

/* -------------------------------------------------------------------------- */
/* reference content — admin-writable, world-readable                          */
/* -------------------------------------------------------------------------- */

describe('reference content', () => {
  const scheme = { id: 'sch-1', name: 'Test scheme', lastVerified: 1, sourceUrl: 'https://example.gov.in' }

  it('refuses a farmer writing reference content', async () => {
    await assertFails(setDoc(doc(asFarmerA(), 'governmentSchemes', 'sch-1'), scheme))
    await assertFails(setDoc(doc(asFarmerA(), 'vouchers', 'v-1'), { id: 'v-1', title: 'Offer' }))
    await assertFails(setDoc(doc(asFarmerA(), 'awarenessArticles', 'a-1'), { id: 'a-1', title: 'Article' }))
  })

  it('lets an administrator seed the reference library', async () => {
    await assertSucceeds(setDoc(doc(asAdmin(), 'governmentSchemes', 'sch-1'), scheme))
    await assertSucceeds(setDoc(doc(asAdmin(), 'vouchers', 'v-1'), { id: 'v-1', title: 'Offer' }))
    await assertSucceeds(setDoc(doc(asAdmin(), 'awarenessArticles', 'a-1'), { id: 'a-1', title: 'Article' }))
  })

  it('lets anyone read reference content, including signed-out visitors', async () => {
    await seed((db) => setDoc(doc(db, 'governmentSchemes', 'sch-1'), scheme))
    await assertSucceeds(getDoc(doc(asAnonymous(), 'governmentSchemes', 'sch-1')))
  })
})

/* -------------------------------------------------------------------------- */
/* productBatches — public read is what a QR scan needs                        */
/* -------------------------------------------------------------------------- */

describe('productBatches', () => {
  it('lets a signed-out visitor read a batch for QR verification', async () => {
    await seed((db) =>
      setDoc(doc(db, 'productBatches', 'bat-1'), {
        id: 'bat-1',
        farmerId: FARMER_A,
        publicFarmerName: 'M. Subramani',
        productName: 'Tomato',
      }),
    )
    await assertSucceeds(getDoc(doc(asAnonymous(), 'productBatches', 'bat-1')))
  })

  it('refuses a batch write from a farmer who does not own it', async () => {
    await assertFails(
      setDoc(doc(asFarmerA(), 'productBatches', 'bat-1'), { id: 'bat-1', farmerId: FARMER_B }),
    )
  })
})

/* -------------------------------------------------------------------------- */
/* community — moderation flags cannot be self-assigned                        */
/* -------------------------------------------------------------------------- */

describe('communityPosts', () => {
  const post = (authorId, extra = {}) => ({
    id: 'post-1',
    authorId,
    title: 'Question',
    body: 'Paddy leaves yellowing',
    category: 'crop-cultivation',
    hidden: false,
    reportedBy: [],
    likes: [],
    commentCount: 0,
    createdAt: 1,
    updatedAt: 1,
    ...extra,
  })

  it('lets a farmer create a clean post', async () => {
    await assertSucceeds(setDoc(doc(asFarmerA(), 'communityPosts', 'post-1'), post(FARMER_A)))
  })

  it('refuses a post created already hidden or already reported', async () => {
    await assertFails(
      setDoc(doc(asFarmerA(), 'communityPosts', 'post-1'), post(FARMER_A, { hidden: true })),
    )
    await assertFails(
      setDoc(doc(asFarmerA(), 'communityPosts', 'post-1'), post(FARMER_A, { reportedBy: [FARMER_A] })),
    )
  })

  it('refuses a farmer rewriting another farmer’s post', async () => {
    await seed((db) => setDoc(doc(db, 'communityPosts', 'post-1'), post(FARMER_B)))
    await assertFails(updateDoc(doc(asFarmerA(), 'communityPosts', 'post-1'), { body: 'Hijacked' }))
  })
})

/* -------------------------------------------------------------------------- */
/* default deny                                                                */
/* -------------------------------------------------------------------------- */

describe('default policy', () => {
  it('denies reading an unlisted collection', async () => {
    await seed((db) => setDoc(doc(db, 'somethingElse', 'x-1'), { secret: 'value' }))
    await assertFails(getDoc(doc(asFarmerA(), 'somethingElse', 'x-1')))
    await assertFails(getDoc(doc(asAdmin(), 'somethingElse', 'x-1')))
  })

  it('denies the audit log to farmers and allows administrators to read it', async () => {
    await seed((db) => setDoc(doc(db, 'auditLogs', 'log-1'), { action: 'setRole', at: 1 }))
    await assertFails(getDoc(doc(asFarmerA(), 'auditLogs', 'log-1')))
    await assertSucceeds(getDoc(doc(asAdmin(), 'auditLogs', 'log-1')))
  })

  it('refuses any client write to the audit log', async () => {
    await assertFails(setDoc(doc(asAdmin(), 'auditLogs', 'log-1'), { action: 'forged' }))
  })
})
