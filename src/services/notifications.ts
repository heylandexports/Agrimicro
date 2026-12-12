import { isFirebaseConfigured } from '../lib/firebase'
import { updateDocById } from './db'
import type { UserDoc } from '../types'

/**
 * Browser push notifications (Firebase Cloud Messaging).
 *
 * In-app notifications always work (Firestore + the bell in the header). Real
 * push needs three things that only exist in a configured project:
 *   1. Notification permission from the farmer,
 *   2. VITE_FIREBASE_VAPID_KEY,
 *   3. the service worker in public/firebase-messaging-sw.js.
 *
 * When any of those is missing this returns an honest message instead of
 * pretending a push token was registered.
 */

export type PushResult = { ok: boolean; message: string }

export function pushSupport(): { supported: boolean; reason: string } {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return { supported: false, reason: 'This browser does not support notifications.' }
  }
  return { supported: true, reason: '' }
}

export async function enableBrowserPush(uid: string): Promise<PushResult> {
  const support = pushSupport()
  if (!support.supported) return { ok: false, message: support.reason }

  if (Notification.permission === 'denied') {
    return {
      ok: false,
      message: 'Notifications are blocked for this site. Allow them in your browser settings to turn push alerts on.',
    }
  }

  const permission = await Notification.requestPermission()
  if (permission !== 'granted') {
    return { ok: false, message: 'Push alerts were not enabled — permission was not granted.' }
  }

  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined
  if (!isFirebaseConfigured || !vapidKey) {
    return {
      ok: false,
      message:
        'Permission granted. Push delivery needs a Firebase project with a VAPID key configured — until then alerts appear in your Notifications page.',
    }
  }

  try {
    const { app } = await import('../lib/firebase')
    if (!app) throw new Error('Firebase is not initialised.')
    const { getMessaging, getToken } = await import('firebase/messaging')
    const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js')
    const token = await getToken(getMessaging(app), {
      vapidKey,
      serviceWorkerRegistration: registration,
    })
    if (!token) return { ok: false, message: 'The device did not return a push token. Try again later.' }
    await updateDocById<UserDoc>('users', uid, { fcmToken: token, updatedAt: Date.now() })
    return { ok: true, message: 'Push alerts are now enabled for this device.' }
  } catch (error) {
    console.error('[AgriGrow] Push registration failed:', error)
    return {
      ok: false,
      message:
        'Push registration failed. In-app notifications still work. Check the browser console for the underlying error.',
    }
  }
}
