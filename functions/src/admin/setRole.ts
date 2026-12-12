import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { getAuth } from 'firebase-admin/auth'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'
import { requireAdmin, asString, audit } from '../lib/guards.js'

/**
 * setUserRole — the ONLY way an administrator role is granted.
 *
 * The role lives in a Firebase Auth custom claim, which the client cannot write.
 * Firestore rules read `request.auth.token.role`, so this claim is the single
 * source of truth for privileged access.
 *
 * Only an existing administrator can call it, and the audit log records who
 * granted what to whom.
 */

const ALLOWED_ROLES = ['farmer', 'buyer', 'admin']

export const setUserRole = onCall(
  { region: 'asia-south1', enforceAppCheck: true, cors: true, timeoutSeconds: 30 },
  async (request) => {
    const actorUid = requireAdmin(request)
    const targetUid = asString(request.data?.uid, 'uid', 128)
    const role = asString(request.data?.role, 'role', 20)

    if (!ALLOWED_ROLES.includes(role)) {
      throw new HttpsError('invalid-argument', `Role must be one of: ${ALLOWED_ROLES.join(', ')}.`)
    }
    if (targetUid === actorUid && role !== 'admin') {
      throw new HttpsError('failed-precondition', 'An administrator cannot remove their own admin role.')
    }

    const db = getFirestore()
    const auth = getAuth()

    const userRecord = await auth.getUser(targetUid).catch(() => null)
    if (!userRecord) throw new HttpsError('not-found', 'That account does not exist.')

    const existingClaims = userRecord.customClaims ?? {}
    await auth.setCustomUserClaims(targetUid, { ...existingClaims, role })

    // Mirror the role for display only. Firestore rules read the claim, not this
    // field, so a stale mirror can never grant access.
    await db.collection('users').doc(targetUid).set(
      { role, updatedAt: Date.now(), roleUpdatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    )

    await db.collection('notifications').add({
      userId: targetUid,
      type: 'system',
      title: 'Your account role was updated',
      body: `An administrator set your role to “${role}”. Sign out and back in for it to take effect on every device.`,
      link: '/app/profile',
      read: false,
      createdAt: Date.now(),
    })

    await audit({
      actorUid,
      action: 'admin.setUserRole',
      target: `users/${targetUid}`,
      detail: { role },
    })

    return {
      ok: true,
      uid: targetUid,
      role,
      note: 'The claim is set. The affected user must refresh their ID token (sign out and in) for rules to see the new role.',
    }
  },
)

/** Revokes a user's refresh tokens — useful after a security incident. */
export const revokeSessions = onCall(
  { region: 'asia-south1', enforceAppCheck: true, cors: true },
  async (request) => {
    const actorUid = requireAdmin(request)
    const targetUid = asString(request.data?.uid, 'uid', 128)
    await getAuth().revokeRefreshTokens(targetUid)
    await audit({ actorUid, action: 'admin.revokeSessions', target: `users/${targetUid}` })
    return { ok: true }
  },
)
