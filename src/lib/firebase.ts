import { initializeApp, type FirebaseApp } from 'firebase/app'
import { getAuth, type Auth } from 'firebase/auth'
import { getFirestore, type Firestore } from 'firebase/firestore'
import { getStorage, type FirebaseStorage } from 'firebase/storage'

/**
 * Firebase web-app configuration.
 *
 * These VITE_* values are PUBLIC identifiers, not secrets — they identify the
 * project to the browser. Everything sensitive (Gemini key, payment secret,
 * SMS key, AGMARKNET key, service-account credentials) lives only in Cloud
 * Functions and is never bundled into the client. See README.md.
 */
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
}

/**
 * True only when a real Firebase project has been wired up via .env.local.
 * When false the app runs in DEMO mode: the identical UI and service layer,
 * backed by a local store instead of Firestore, so the whole product can be
 * reviewed without credentials. Demo mode is always labelled in the UI.
 */
export const isFirebaseConfigured: boolean = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId,
)

let app: FirebaseApp | null = null
let auth: Auth | null = null
let db: Firestore | null = null
let storage: FirebaseStorage | null = null

if (isFirebaseConfigured) {
  try {
    app = initializeApp(firebaseConfig)
    auth = getAuth(app)
    db = getFirestore(app)
    storage = getStorage(app)
  } catch (error) {
    // Never crash the whole app because of a bad config — surface it instead.
    console.error('[AgriGrow] Firebase initialisation failed:', error)
  }
}

export { app, auth, db, storage, firebaseConfig }

/**
 * Firebase App Check (reCAPTCHA v3) — enabled only when a site key is present.
 * It protects Firestore, Storage and callable Functions from requests that do
 * not come from this application. Enforcement is switched on in the Firebase
 * console once you have confirmed valid traffic is being attested.
 */
if (isFirebaseConfigured && app) {
  const appCheckSiteKey = import.meta.env.VITE_FIREBASE_APP_CHECK_SITE_KEY as string | undefined
  if (appCheckSiteKey) {
    const initializedApp = app
    import('firebase/app-check')
      .then(({ initializeAppCheck, ReCaptchaV3Provider }) => {
        initializeAppCheck(initializedApp, {
          provider: new ReCaptchaV3Provider(appCheckSiteKey),
          isTokenAutoRefreshEnabled: true,
        })
      })
      .catch((error) => {
        console.error('[AgriGrow] App Check initialisation failed:', error)
      })
  }
}

export const missingFirebaseVars: string[] = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
].filter((key) => !(import.meta.env[key] as string | undefined))

export const publicAppUrl: string =
  (import.meta.env.VITE_PUBLIC_APP_URL as string | undefined) ||
  (typeof window !== 'undefined' ? window.location.origin : '')
