// Preflight for the Firestore rules test suite: confirms every API name that
// rules-test/firestore.rules.test.mjs imports actually exists in the installed
// packages. Useful because the rules tests themselves need Java + firebase-tools
// to run, and this catches a bad import in seconds without either.
//
// Run with: node scripts/check-rules-api.mjs
const checks = await Promise.all([import('@firebase/rules-unit-testing'), import('firebase/firestore')])
const [rules, fs] = checks
const need = ['initializeTestEnvironment', 'assertFails', 'assertSucceeds']
const needFs = ['doc', 'getDoc', 'setDoc', 'updateDoc', 'deleteDoc']
const missing = [
  ...need.filter((k) => typeof rules[k] !== 'function'),
  ...needFs.filter((k) => typeof fs[k] !== 'function'),
]
console.log(missing.length ? `MISSING: ${missing.join(', ')}` : 'ALL_API_NAMES_RESOLVE')
