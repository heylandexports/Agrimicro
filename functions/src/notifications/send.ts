import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'
import { getMessaging } from 'firebase-admin/messaging'
import { requireAdmin, requireUid, asString, audit } from '../lib/guards.js'

/**
 * sendNotification
 *
 * Two callable entry points:
 *  - sendNotification (admin only): writes an in-app notification for one or all
 *    farmers, then attempts push delivery for those who enabled it.
 *  - sendOrderNotification is unnecessary here: order events are written by
 *    updateOrderStatus, which calls dispatch() below.
 *
 * Channel discipline: in-app always; push only when the farmer has a token AND
 * notificationPrefs.push is true; email/SMS only when the corresponding provider
 * secret is configured (not implemented in this build — the function reports
 * what it skipped instead of pretending it was delivered).
 */

interface NotificationPayload {
  userId: string
  type: string
  title: string
  body: string
  link?: string
}

async function dispatch(payload: NotificationPayload): Promise<{ pushed: boolean; tokenFound: boolean }> {
  const db = getFirestore()
  const userSnapshot = await db.collection('users').doc(payload.userId).get()
  const user = userSnapshot.data() as Record<string, unknown> | undefined
  const token = typeof user?.fcmToken === 'string' ? user.fcmToken : ''
  const prefs = (user?.notificationPrefs ?? {}) as Record<string, unknown>

  if (!token || prefs.push !== true) {
    return { pushed: false, tokenFound: Boolean(token) }
  }

  try {
    await getMessaging().send({
      token,
      notification: { title: payload.title, body: payload.body },
      data: { link: payload.link ?? '/app/notifications', type: payload.type },
      webpush: {
        fcmOptions: { link: payload.link ?? '/app/notifications' },
      },
    })
    return { pushed: true, tokenFound: true }
  } catch (error) {
    console.warn('[sendNotification] Push delivery failed:', error)
    return { pushed: false, tokenFound: true }
  }
}

export const sendNotification = onCall(
  { region: 'asia-south1', enforceAppCheck: true, cors: true, timeoutSeconds: 60 },
  async (request) => {
    const actorUid = requireAdmin(request)
    const target = asString(request.data?.target, 'target', 120)
    const title = asString(request.data?.title, 'title', 120)
    const body = asString(request.data?.body, 'body', 800)
    const link = typeof request.data?.link === 'string' ? request.data.link.slice(0, 200) : '/app'
    const type = typeof request.data?.type === 'string' ? request.data.type.slice(0, 40) : 'system'

    const db = getFirestore()
    const recipients =
      target === 'all'
        ? (await db.collection('users').where('role', '==', 'farmer').limit(2000).get()).docs.map((doc) => doc.id)
        : [target]

    if (!recipients.length) throw new HttpsError('not-found', 'No recipients matched that target.')

    let pushed = 0
    for (const userId of recipients) {
      await db.collection('notifications').add({
        userId,
        type,
        title,
        body,
        link,
        read: false,
        createdAt: Date.now(),
        createdAtServer: FieldValue.serverTimestamp(),
      })
      const result = await dispatch({ userId, type, title, body, link })
      if (result.pushed) pushed += 1
    }

    await audit({
      actorUid,
      action: 'notifications.send',
      target,
      detail: { recipients: recipients.length, pushed, title },
    })

    return {
      ok: true,
      recipients: recipients.length,
      pushDelivered: pushed,
      note:
        pushed === 0
          ? 'In-app notifications were written. No farmer had push enabled on a registered device, so no push was sent.'
          : undefined,
    }
  },
)

/** Helper for other functions (order status, weather, emergency updates). */
export async function notifyFarmer(payload: NotificationPayload): Promise<void> {
  const db = getFirestore()
  await db.collection('notifications').add({
    ...payload,
    link: payload.link ?? '/app/notifications',
    read: false,
    createdAt: Date.now(),
    createdAtServer: FieldValue.serverTimestamp(),
  })
  await dispatch(payload)
}

export const sendTestNotification = onCall(
  { region: 'asia-south1', enforceAppCheck: true, cors: true },
  async (request) => {
    const uid = requireUid(request)
    const result = await dispatch({
      userId: uid,
      type: 'system',
      title: 'AgriGrow test notification',
      body: 'If you can see this, push delivery works on this device.',
      link: '/app/notifications',
    })
    return {
      ...result,
      message: result.pushed
        ? 'Push delivered.'
        : result.tokenFound
          ? 'A device token exists, but push is disabled in your notification preferences or delivery failed.'
          : 'No device token registered. Enable push in Settings first.',
    }
  },
)
