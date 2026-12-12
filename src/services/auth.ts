import { isFirebaseConfigured } from '../lib/firebase'
import { dataMode, createDoc, getDocById, newId, updateDocById } from './db'
import { DEMO_UID } from './demoSeed'
import type { FarmerProfile, LanguageCode, UserDoc } from '../types'

/**
 * Authentication service.
 *
 * Firebase mode: Firebase Authentication (email + password, email verification,
 * password reset, phone OTP via reCAPTCHA). Roles are NEVER taken from the
 * client — `role` is written once at registration, and privilege escalation is
 * blocked by Firestore rules (users/{uid}.role is immutable from the browser).
 *
 * Demo mode: a browser-local account list so the flow can be reviewed without a
 * project. It is NOT secure and is labelled as demo data. Passwords are kept as
 * a reversible encoding only to avoid storing plaintext in a screenshot-able
 * localStorage dump — never as a real security measure.
 */

export interface SignUpInput {
  fullName: string
  mobile: string
  email: string
  password: string
  state: string
  district: string
  village: string
  address: string
  language: LanguageCode
}

const ACCOUNTS_KEY = 'agrigrow.demo.v1.accounts'
const SESSION_KEY = 'agrigrow.demo.v1.session'

const STATE_CODES: Record<string, string> = {
  'Tamil Nadu': 'TN',
  Karnataka: 'KA',
  Kerala: 'KL',
  'Andhra Pradesh': 'AP',
  Telangana: 'TS',
  Maharashtra: 'MH',
  Gujarat: 'GJ',
  'Madhya Pradesh': 'MP',
  'Uttar Pradesh': 'UP',
  Punjab: 'PB',
  Haryana: 'HR',
  'West Bengal': 'WB',
  Odisha: 'OD',
  Bihar: 'BR',
  Rajasthan: 'RJ',
  Assam: 'AS',
}

export function generateFarmerId(state: string): string {
  const code = STATE_CODES[state] ?? 'IN'
  const serial = String(Math.floor(1000 + Math.random() * 8999))
  return `AG-${code}-${serial}`
}

interface DemoAccount {
  uid: string
  email: string
  passwordEncoded: string
  createdAt: number
}

function readAccounts(): DemoAccount[] {
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_KEY)
    return raw ? (JSON.parse(raw) as DemoAccount[]) : []
  } catch {
    return []
  }
}

function writeAccounts(accounts: DemoAccount[]): void {
  window.localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts))
}

function encodePassword(value: string): string {
  // Demo-only obfuscation. Firebase Authentication does the real hashing.
  try {
    return btoa(unescape(encodeURIComponent(value)))
  } catch {
    return value
  }
}

export class AuthError extends Error {
  code: string
  constructor(message: string, code = 'auth/unknown') {
    super(message)
    this.code = code
    this.name = 'AuthError'
  }
}

function friendlyAuthError(error: unknown): AuthError {
  const code =
    typeof error === 'object' && error && 'code' in error
      ? String((error as { code: unknown }).code)
      : 'auth/unknown'
  const messages: Record<string, string> = {
    'auth/invalid-credential': 'Email or password is incorrect.',
    'auth/invalid-email': 'That email address does not look valid.',
    'auth/user-not-found': 'No account found with that email address.',
    'auth/wrong-password': 'Email or password is incorrect.',
    'auth/email-already-in-use': 'An account already exists with this email address.',
    'auth/weak-password': 'Please choose a password of at least 8 characters.',
    'auth/too-many-requests': 'Too many attempts. Please wait a few minutes and try again.',
    'auth/network-request-failed': 'Network problem. Check your connection and try again.',
    'auth/requires-recent-login': 'Please sign in again before changing this.',
    'auth/invalid-verification-code': 'That OTP is not correct. Please check and re-enter.',
    'auth/operation-not-allowed': 'This sign-in method is not enabled for the project yet.',
  }
  return new AuthError(messages[code] ?? 'Something went wrong. Please try again.', code)
}

/** Creates the users/{uid} + farmerProfiles/{uid} documents after signup. */
async function provisionFarmer(input: SignUpInput, uid: string): Promise<UserDoc> {
  const timestamp = Date.now()
  const userDoc: UserDoc = {
    uid,
    farmerId: generateFarmerId(input.state),
    fullName: input.fullName.trim(),
    email: input.email.trim().toLowerCase(),
    mobile: input.mobile.trim(),
    role: 'farmer',
    language: input.language,
    state: input.state,
    district: input.district,
    village: input.village,
    address: input.address,
    emailVerified: dataMode === 'demo' ? false : false,
    phoneVerified: false,
    createdAt: timestamp,
    updatedAt: timestamp,
  }
  await createDoc<UserDoc & { id: string }>('users', { ...userDoc, id: uid })

  const profile: FarmerProfile = {
    id: uid,
    uid,
    farmerId: userDoc.farmerId,
    fullName: userDoc.fullName,
    photoURL: '',
    farmName: '',
    farmLocation: {
      village: input.village,
      district: input.district,
      state: input.state,
      pincode: '',
    },
    farmSizeAcres: null,
    landOwnership: '',
    mainCrops: [],
    irrigationType: '',
    farmingMethod: '',
    preferredCategories: [],
    bankDetails: null,
    annualIncomeInr: null,
    farmerCategory: '',
    verificationStatus: 'unverified',
    profileCompletion: 30,
    createdAt: timestamp,
    updatedAt: timestamp,
  }
  await createDoc('farmerProfiles', profile)
  return userDoc
}

export const authService = {
  /** True when real Firebase Auth is driving the session. */
  usingFirebase: isFirebaseConfigured,

  /**
   * Demo mode only: makes sure the sample farmer has a sign-in account row so
   * "Open the demo farm" works after a data reset. No effect on Firebase mode.
   */
  ensureDemoAccount(): void {
    if (isFirebaseConfigured) return
    try {
      const accounts = readAccounts()
      if (accounts.some((account) => account.uid === DEMO_UID)) return
      accounts.push({
        uid: DEMO_UID,
        email: DEMO_CREDENTIALS.email,
        passwordEncoded: encodePassword(DEMO_CREDENTIALS.password),
        createdAt: Date.now(),
      })
      writeAccounts(accounts)
      window.localStorage.setItem('agrigrow.demo.v1.emailVerified', 'yes')
    } catch {
      /* a read-only storage sandbox simply cannot demo a session */
    }
  },

  isEmailVerified(): boolean {
    return Boolean(window.localStorage.getItem('agrigrow.demo.v1.emailVerified'))
  },

  async signUp(input: SignUpInput): Promise<UserDoc> {
    if (isFirebaseConfigured) {
      try {
        const { auth } = await import('../lib/firebase')
        const { createUserWithEmailAndPassword, updateProfile, sendEmailVerification } = await import(
          'firebase/auth'
        )
        if (!auth) throw new AuthError('Firebase Auth is not initialised.')
        const credential = await createUserWithEmailAndPassword(
          auth,
          input.email.trim().toLowerCase(),
          input.password,
        )
        await updateProfile(credential.user, { displayName: input.fullName.trim() })
        // Fire-and-forget: a mail-delivery hiccup must not lose the account.
        sendEmailVerification(credential.user).catch(() => undefined)
        return await provisionFarmer(input, credential.user.uid)
      } catch (error) {
        throw friendlyAuthError(error)
      }
    }

    // ---- demo mode ----
    const email = input.email.trim().toLowerCase()
    const accounts = readAccounts()
    if (accounts.some((account) => account.email === email)) {
      throw new AuthError('An account already exists with this email address.', 'auth/email-already-in-use')
    }
    const uid = newId('demo')
    accounts.push({ uid, email, passwordEncoded: encodePassword(input.password), createdAt: Date.now() })
    writeAccounts(accounts)
    window.localStorage.setItem(SESSION_KEY, uid)
    return provisionFarmer(input, uid)
  },

  async signIn(email: string, password: string): Promise<string> {
    const normalised = email.trim().toLowerCase()
    if (isFirebaseConfigured) {
      try {
        const { auth } = await import('../lib/firebase')
        const { signInWithEmailAndPassword } = await import('firebase/auth')
        if (!auth) throw new AuthError('Firebase Auth is not initialised.')
        const credential = await signInWithEmailAndPassword(auth, normalised, password)
        return credential.user.uid
      } catch (error) {
        throw friendlyAuthError(error)
      }
    }
    const account = readAccounts().find((item) => item.email === normalised)
    if (!account || account.passwordEncoded !== encodePassword(password)) {
      throw new AuthError('Email or password is incorrect.', 'auth/invalid-credential')
    }
    window.localStorage.setItem(SESSION_KEY, account.uid)
    return account.uid
  },

  async signOut(): Promise<void> {
    if (isFirebaseConfigured) {
      const { auth } = await import('../lib/firebase')
      const { signOut } = await import('firebase/auth')
      if (auth) await signOut(auth)
      return
    }
    window.localStorage.removeItem(SESSION_KEY)
  },

  async sendPasswordReset(email: string): Promise<void> {
    if (isFirebaseConfigured) {
      try {
        const { auth } = await import('../lib/firebase')
        const { sendPasswordResetEmail } = await import('firebase/auth')
        if (!auth) throw new AuthError('Firebase Auth is not initialised.')
        await sendPasswordResetEmail(auth, email.trim().toLowerCase())
        return
      } catch (error) {
        throw friendlyAuthError(error)
      }
    }
    const account = readAccounts().find((item) => item.email === email.trim().toLowerCase())
    if (!account) {
      throw new AuthError('No account found with that email address.', 'auth/user-not-found')
    }
    // Demo mode cannot send email; the UI states this plainly.
  },

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    if (isFirebaseConfigured) {
      try {
        const { auth } = await import('../lib/firebase')
        const { EmailAuthProvider, reauthenticateWithCredential, updatePassword } = await import(
          'firebase/auth'
        )
        const user = auth?.currentUser
        if (!user || !user.email) throw new AuthError('Please sign in again.')
        const credential = EmailAuthProvider.credential(user.email, currentPassword)
        await reauthenticateWithCredential(user, credential)
        await updatePassword(user, newPassword)
        return
      } catch (error) {
        throw friendlyAuthError(error)
      }
    }
    const uid = window.localStorage.getItem(SESSION_KEY)
    const accounts = readAccounts()
    const account = accounts.find((item) => item.uid === uid)
    if (!account) throw new AuthError('Please sign in again.', 'auth/user-not-found')
    if (account.passwordEncoded !== encodePassword(currentPassword)) {
      throw new AuthError('Current password is incorrect.', 'auth/wrong-password')
    }
    account.passwordEncoded = encodePassword(newPassword)
    writeAccounts(accounts)
  },

  /**
   * Re-reads the verification state from Firebase (real project) or records it in
   * the demo store, then mirrors it onto users/{uid}. Returns the current state.
   */
  async syncEmailVerification(uid: string): Promise<boolean> {
    if (isFirebaseConfigured) {
      try {
        const { auth } = await import('../lib/firebase')
        const { reload } = await import('firebase/auth')
        if (!auth?.currentUser) return false
        await reload(auth.currentUser)
        const verified = Boolean(auth.currentUser.emailVerified)
        if (verified) {
          await updateDocById<UserDoc>('users', uid, { emailVerified: true, updatedAt: Date.now() })
        }
        return verified
      } catch (error) {
        throw friendlyAuthError(error)
      }
    }
    window.localStorage.setItem('agrigrow.demo.v1.emailVerified', 'yes')
    await updateDocById<UserDoc>('users', uid, { emailVerified: true, updatedAt: Date.now() })
    return true
  },

  /** Demo-only stand-in for clicking the link in a verification email. */
  async markEmailVerified(uid: string): Promise<void> {
    window.localStorage.setItem('agrigrow.demo.v1.emailVerified', 'yes')
    await updateDocById<UserDoc>('users', uid, { emailVerified: true, updatedAt: Date.now() })
  },

  /** Confirms the OTP sent by startPhoneVerification and links the number. */
  async confirmPhoneOtp(uid: string, verificationId: string, code: string): Promise<void> {
    if (!isFirebaseConfigured) {
      throw new AuthError(
        'Phone OTP needs Firebase Authentication with the Phone provider enabled. Demo mode cannot verify a number.',
        'demo/no-sms',
      )
    }
    try {
      const { auth } = await import('../lib/firebase')
      const { PhoneAuthProvider, linkWithCredential } = await import('firebase/auth')
      if (!auth?.currentUser) throw new AuthError('Please sign in again before verifying your number.')
      const credential = PhoneAuthProvider.credential(verificationId, code.trim())
      await linkWithCredential(auth.currentUser, credential)
      await updateDocById<UserDoc>('users', uid, { phoneVerified: true, updatedAt: Date.now() })
    } catch (error) {
      throw friendlyAuthError(error)
    }
  },

  async resendEmailVerification(): Promise<void> {
    if (isFirebaseConfigured) {
      const { auth } = await import('../lib/firebase')
      const { sendEmailVerification } = await import('firebase/auth')
      if (auth?.currentUser) await sendEmailVerification(auth.currentUser)
      return
    }
    throw new AuthError(
      'Email delivery is only available when Firebase is configured. In demo mode use "I have verified" below.',
      'demo/no-email',
    )
  },

  /**
   * Phone OTP. Requires Firebase (and the Phone provider enabled in the
   * console) plus a visible reCAPTCHA container — it cannot be faked in demo
   * mode, so demo mode reports that clearly instead of pretending.
   */
  async startPhoneVerification(phone: string, recaptchaContainerId: string): Promise<string> {
    if (!isFirebaseConfigured) {
      throw new AuthError(
        'Phone OTP needs Firebase Authentication with the Phone provider enabled. Demo mode cannot send real SMS.',
        'demo/no-sms',
      )
    }
    try {
      const { auth } = await import('../lib/firebase')
      const { RecaptchaVerifier, signInWithPhoneNumber } = await import('firebase/auth')
      if (!auth) throw new AuthError('Firebase Auth is not initialised.')
      const verifier = new RecaptchaVerifier(auth, recaptchaContainerId, { size: 'invisible' })
      const confirmation = await signInWithPhoneNumber(auth, phone, verifier)
      return confirmation.verificationId
    } catch (error) {
      throw friendlyAuthError(error)
    }
  },

  async getSignedInUid(): Promise<string | null> {
    if (isFirebaseConfigured) {
      const { auth } = await import('../lib/firebase')
      return auth?.currentUser?.uid ?? null
    }
    return window.localStorage.getItem(SESSION_KEY)
  },

  async fetchUserDoc(uid: string): Promise<UserDoc | null> {
    return getDocById<UserDoc>('users', uid)
  },

  /** Subscribes to session changes. Returns an unsubscribe function. */
  subscribe(onChange: (uid: string | null) => void): () => void {
    if (isFirebaseConfigured) {
      let active = true
      let unsubscribe: (() => void) | null = null
      import('firebase/auth').then(({ onAuthStateChanged }) => {
        import('../lib/firebase').then(({ auth }) => {
          if (!auth || !active) return
          unsubscribe = onAuthStateChanged(auth, (user) => onChange(user?.uid ?? null))
        })
      })
      return () => {
        active = false
        unsubscribe?.()
      }
    }
    // Demo: the session is a localStorage key, so polls are enough and are
    // also driven explicitly by sign-in/out calls.
    onChange(window.localStorage.getItem(SESSION_KEY))
    const handler = (event: StorageEvent) => {
      if (event.key === SESSION_KEY) onChange(event.newValue)
    }
    window.addEventListener('storage', handler)
    return () => window.removeEventListener('storage', handler)
  },

  /** Re-reads the session (used right after sign-in in demo mode). */
  notifySession(): string | null {
    return window.localStorage.getItem(SESSION_KEY)
  },
}

export const DEMO_CREDENTIALS = {
  email: 'demo.farmer@agrigrow.app',
  password: 'Demo@1234',
}
