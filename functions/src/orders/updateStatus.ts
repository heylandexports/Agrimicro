import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'
import { requireUid, asString, audit } from '../lib/guards.js'

/**
 * updateOrderStatus
 *
 * The farmer UI updates fulfilment fields directly under a tightly-scoped
 * Firestore rule. This function is the authoritative path for anything that
 * touches money or a status other than the fulfilment chain: it re-checks the
 * transition, recalculates the payable total from stored prices, and writes an
 * audit entry. Sensitive order changes from the browser should be routed here.
 */

const ALLOWED_TRANSITIONS: Record<string, string[]> = {
  new: ['accepted', 'cancelled'],
  'pending-confirmation': ['accepted', 'cancelled'],
  accepted: ['preparing', 'cancelled'],
  preparing: ['pickup-scheduled', 'cancelled'],
  'pickup-scheduled': ['in-transit', 'cancelled'],
  'in-transit': ['delivered'],
  delivered: [],
  cancelled: [],
}

export const updateOrderStatus = onCall(
  { region: 'asia-south1', enforceAppCheck: true, cors: true, timeoutSeconds: 30 },
  async (request) => {
    const uid = requireUid(request)
    const orderId = asString(request.data?.orderId, 'orderId', 120)
    const nextStatus = asString(request.data?.status, 'status', 40)
    const note = typeof request.data?.note === 'string' ? request.data.note.slice(0, 500) : ''

    const db = getFirestore()
    const orderRef = db.collection('orders').doc(orderId)
    const isAdmin = request.auth?.token?.role === 'admin'

    const result = await db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(orderRef)
      if (!snapshot.exists) throw new HttpsError('not-found', 'That order does not exist.')

      const order = snapshot.data() as Record<string, unknown>
      if (!isAdmin && order.farmerId !== uid) {
        throw new HttpsError('permission-denied', 'This order belongs to another farmer.')
      }

      const currentStatus = String(order.status ?? '')
      const allowed = ALLOWED_TRANSITIONS[currentStatus] ?? []
      if (!allowed.includes(nextStatus)) {
        throw new HttpsError(
          'failed-precondition',
          `An order cannot move from “${currentStatus}” to “${nextStatus}”.`,
        )
      }

      // Recalculate from stored values — a client cannot inflate a total.
      const goodsAmount = Number(order.goodsAmount ?? 0)
      const transportCharge = Number(order.transportCharge ?? 0)
      const totalAmount = Math.round((goodsAmount + transportCharge) * 100) / 100

      const timeline = Array.isArray(order.timeline) ? order.timeline : []
      transaction.update(orderRef, {
        status: nextStatus,
        totalAmount,
        timeline: [
          ...timeline,
          { status: nextStatus, at: Date.now(), note, by: uid },
        ],
        ...(nextStatus === 'cancelled' ? { cancelReason: note || 'Cancelled' } : {}),
        updatedAt: Date.now(),
        updatedAtServer: FieldValue.serverTimestamp(),
      })

      return { previousStatus: currentStatus, nextStatus, totalAmount }
    })

    await audit({
      actorUid: uid,
      action: 'order.status',
      target: `orders/${orderId}`,
      detail: result,
    })

    return { ok: true, ...result }
  },
)
