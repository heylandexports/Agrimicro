import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { authService, DEMO_CREDENTIALS, type SignUpInput } from '../services/auth'
import { dataMode, ensureDemoSeed, getDocById, updateDocById } from '../services/db'
import { translate } from '../i18n'
import type { DataMode, FarmerProfile, LanguageCode, UserDoc } from '../types'

export interface Toast {
  id: string
  message: string
  tone: 'success' | 'error' | 'info'
}

interface AppContextValue {
  ready: boolean
  uid: string | null
  user: UserDoc | null
  profile: FarmerProfile | null
  language: LanguageCode
  dataMode: DataMode
  toasts: Toast[]
  unreadNotifications: number
  setUnreadNotifications: (count: number) => void
  setLanguage: (language: LanguageCode) => void
  t: (key: string) => string
  signIn: (email: string, password: string) => Promise<void>
  signInAsDemo: () => Promise<void>
  signUp: (input: SignUpInput) => Promise<void>
  signOut: () => Promise<void>
  refreshUser: () => Promise<void>
  refreshProfile: () => Promise<void>
  saveProfile: (patch: Partial<FarmerProfile>) => Promise<void>
  saveUser: (patch: Partial<UserDoc>) => Promise<void>
  toast: (message: string, tone?: Toast['tone']) => void
  dismissToast: (id: string) => void
}

const AppContext = createContext<AppContextValue | null>(null)

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [uid, setUid] = useState<string | null>(null)
  const [user, setUser] = useState<UserDoc | null>(null)
  const [profile, setProfile] = useState<FarmerProfile | null>(null)
  const [language, setLanguageState] = useState<LanguageCode>('en')
  const [toasts, setToasts] = useState<Toast[]>([])
  const [unreadNotifications, setUnreadNotifications] = useState(0)
  const toastTimers = useRef<Record<string, number>>({})

  const dismissToast = useCallback((id: string) => {
    setToasts((current) => current.filter((item) => item.id !== id))
  }, [])

  const toast = useCallback(
    (message: string, tone: Toast['tone'] = 'success') => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`
      setToasts((current) => [...current.slice(-3), { id, message, tone }])
      const timer = window.setTimeout(() => dismissToast(id), 4500)
      toastTimers.current[id] = timer
    },
    [dismissToast],
  )

  useEffect(() => {
    const timers = toastTimers.current
    return () => {
      Object.values(timers).forEach((timer) => window.clearTimeout(timer))
    }
  }, [])

  const loadSession = useCallback(async (nextUid: string | null) => {
    if (!nextUid) {
      setUid(null)
      setUser(null)
      setProfile(null)
      return
    }
    try {
      const [userDoc, profileDoc] = await Promise.all([
        getDocById<UserDoc>('users', nextUid),
        getDocById<FarmerProfile>('farmerProfiles', nextUid),
      ])
      setUid(nextUid)
      setUser(userDoc)
      setProfile(profileDoc)
      if (userDoc?.language) setLanguageState(userDoc.language)
    } catch (error) {
      console.error('[AgriGrow] Failed to load the signed-in profile:', error)
      setUid(nextUid)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    let unsubscribe: (() => void) | null = null
    ;(async () => {
      await ensureDemoSeed()
      if (dataMode === 'demo') authService.ensureDemoAccount()
      if (cancelled) return
      const initial = await authService.getSignedInUid()
      if (cancelled) return
      await loadSession(initial)
      setReady(true)
      unsubscribe = authService.subscribe((nextUid) => {
        if (nextUid !== initial) void loadSession(nextUid)
      })
    })()
    return () => {
      cancelled = true
      unsubscribe?.()
    }
  }, [loadSession])

  const refreshUser = useCallback(async () => {
    if (!uid) return
    const doc = await getDocById<UserDoc>('users', uid)
    setUser(doc)
  }, [uid])

  const refreshProfile = useCallback(async () => {
    if (!uid) return
    const doc = await getDocById<FarmerProfile>('farmerProfiles', uid)
    setProfile(doc)
  }, [uid])

  const saveProfile = useCallback(
    async (patch: Partial<FarmerProfile>) => {
      if (!uid) throw new Error('Not signed in')
      const nextCompletion = computeCompletion({ ...(profile ?? {}), ...patch } as FarmerProfile)
      await updateDocById<FarmerProfile>('farmerProfiles', uid, {
        ...patch,
        profileCompletion: nextCompletion,
        updatedAt: Date.now(),
      })
      await refreshProfile()
    },
    [profile, refreshProfile, uid],
  )

  const saveUser = useCallback(
    async (patch: Partial<UserDoc>) => {
      if (!uid) throw new Error('Not signed in')
      // Roles are never writable from the client — the rule layer and this
      // guard both reject role changes.
      const { role: _role, ...safePatch } = patch
      await updateDocById<UserDoc>('users', uid, { ...safePatch, updatedAt: Date.now() })
      await refreshUser()
    },
    [refreshUser, uid],
  )

  const signIn = useCallback(
    async (email: string, password: string) => {
      const nextUid = await authService.signIn(email, password)
      await loadSession(nextUid)
      toast('Signed in successfully.')
    },
    [loadSession, toast],
  )

  const signInAsDemo = useCallback(async () => {
    await ensureDemoSeed()
    try {
      const nextUid = await authService.signIn(DEMO_CREDENTIALS.email, DEMO_CREDENTIALS.password)
      await loadSession(nextUid)
    } catch (error) {
      // If the demo account row was wiped, surface a real message rather than
      // a silently dead button.
      throw error instanceof Error ? error : new Error('Could not start the demo session.')
    }
  }, [loadSession])

  const signUp = useCallback(
    async (input: SignUpInput) => {
      const created = await authService.signUp(input)
      await loadSession(created.uid)
      toast('Account created. Please complete your farm profile.')
    },
    [loadSession, toast],
  )

  const signOut = useCallback(async () => {
    await authService.signOut()
    setUid(null)
    setUser(null)
    setProfile(null)
    setUnreadNotifications(0)
  }, [])

  const setLanguage = useCallback(
    (next: LanguageCode) => {
      setLanguageState(next)
      if (uid) {
        updateDocById<UserDoc>('users', uid, { language: next }).catch(() => undefined)
      }
    },
    [uid],
  )

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  useEffect(() => {
    if (!uid) return
    let active = true
    ;(async () => {
      try {
        const { listDocs } = await import('../services/db')
        const rows = await listDocs<{ userId: string; read: boolean }>('notifications', {
          where: [['userId', '==', uid]],
        })
        if (active) setUnreadNotifications(rows.filter((row) => !row.read).length)
      } catch {
        if (active) setUnreadNotifications(0)
      }
    })()
    return () => {
      active = false
    }
  }, [uid])

  const t = useCallback((key: string) => translate(language, key), [language])

  const value = useMemo<AppContextValue>(
    () => ({
      ready,
      uid,
      user,
      profile,
      language,
      dataMode,
      toasts,
      unreadNotifications,
      setUnreadNotifications,
      setLanguage,
      t,
      signIn,
      signInAsDemo,
      signUp,
      signOut,
      refreshUser,
      refreshProfile,
      saveProfile,
      saveUser,
      toast,
      dismissToast,
    }),
    [
      ready,
      uid,
      user,
      profile,
      language,
      toasts,
      unreadNotifications,
      setLanguage,
      t,
      signIn,
      signInAsDemo,
      signUp,
      signOut,
      refreshUser,
      refreshProfile,
      saveProfile,
      saveUser,
      toast,
      dismissToast,
    ],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext)
  if (!context) throw new Error('useApp must be used inside <AppProvider>')
  return context
}

function computeCompletion(profile: Partial<FarmerProfile>): number {
  const checks: boolean[] = [
    Boolean(profile.fullName),
    Boolean(profile.farmName),
    Boolean(profile.farmLocation?.village && profile.farmLocation?.district),
    Boolean(profile.farmSizeAcres),
    Boolean(profile.mainCrops && profile.mainCrops.length > 0),
    Boolean(profile.irrigationType),
    Boolean(profile.farmingMethod),
    Boolean(profile.preferredCategories && profile.preferredCategories.length > 0),
    Boolean(profile.landOwnership),
    Boolean(profile.photoURL),
  ]
  return Math.round((checks.filter(Boolean).length / checks.length) * 100)
}
