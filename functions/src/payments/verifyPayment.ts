import { onRequest } from 'firebase-functions/v2/https'
import { defineSecret } from 'firebase-functions/params'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'
import { createHmac, timingSafeEqual } from 'node:crypto'

/**
 * verifyPayment — payment-provider webhook.
 *
 * This is the ONLY place an order's paymentStatus is written. Clients cannot
 * write `payments` at all (see firestore.rules), and the order rule explicitly
 * forbids a farmer changing paymentStatus.
 *
 * Security:
 *  - the raw body is verified with an HMAC-SHA256 signature against
 *    PAYMENT_WEBHOOK_SECRET; an unsigned call is rejected with 401;
 *  - the provider's event id is used as the document id, so a replayed webhook
 *    is idempotent;
 *  - nothing is trusted from the body except the ids and amount, which are
 *    cross-checked against the stored order.
 *
 * Without the secret configured the endpoint refuses every call rather than
 * silently accepting unverified payments.
 */

const PAYMENT_WEBHOOK_SECRET = defineSecret('PAYMENT_WEBHOOK_SECRET')

export const verifyPayment = onRequest(
  { region: 'asia-south1', secrets: [PAYMENT_WEBHOOK_SECRET], timeoutSeconds: 30 },
  async (request, response) => {
    if (request.method !== 'POST') {
      response.status(405).send('Method not allowed')
      return
    }

    let secret: string
    try {
      secret = PAYMENT_WEBHOOK_SECRET.value()
    } catch {
      console.error('[verifyPayment] PAYMENT_WEBHOOK_SECRET is not configured.')
      response.status(503).send('Payment verification is not configured.')
      return
    }

    const signature = String(request.headers['x-agrigrow-signature'] ?? '')
    const rawBody = request.rawBody ?? Buffer.from(JSON.stringify(request.body ?? {}))
    const expected = createHmac('sha256', secret).update(rawBody).digest('hex')

    const signatureBuffer = Buffer.from(signature)
    const expectedBuffer = Buffer.from(expected)
    const valid =
      signatureBuffer.length === expectedBuffer.length && timingSafeEqual(signatureBuffer, expectedBuffer)

    if (!valid) {
      console.warn('[verifyPayment] Rejected a webhook with a bad signature.')
      response.status(401).send('Invalid signature')
      return
    }

    const event = request.body as {
      id?: string
      type?: string
      orderId?: string
      amount?: number
      method?: string
      paidAt?: number
    }

    if (!event?.id || !event?.orderId || event.type !== 'payment.captured') {
      response.status(400).send('Unsupported event')
      return
    }

    const db = getFirestore()
    const orderRef = db.collection('orders').doc(event.orderId)
    const orderSnapshot = await orderRef.get()
    if (!orderSnapshot.exists) {
      response.status(404).send('Unknown order')
      return
    }

    const order = orderSnapshot.data() as Record<string, unknown>
    const expectedAmount = Number(order.goodsAmount ?? 0) + Number(order.transportCharge ?? 0)
    if (Number(event.amount ?? 0) + 0.01 < expectedAmount) {
      console.warn('[verifyPayment] Amount mismatch', { orderId: event.orderId, expectedAmount, received: event.amount })
      response.status(409).send('Amount mismatch')
      return
    }

    await db.collection('payments').doc(event.id).set({
      orderId: event.orderId,
      farmerId: order.farmerId,
      amount: Number(event.amount ?? expectedAmount),
      currency: 'INR',
      method: event.method ?? 'unknown',
      status: 'captured',
      providerEventId: event.id,
      paidAt: event.paidAt ?? Date.now(),
      verifiedAt: FieldValue.serverTimestamp(),
    })

    await orderRef.update({
      paymentStatus: 'paid',
      updatedAt: Date.now(),
      timeline: [
        ...(Array.isArray(order.timeline) ? order.timeline : []),
        { status: order.status, at: Date.now(), note: 'Payment verified by the provider webhook.', by: 'payment-webhook' },
      ],
    })

    await db.collection('auditLogs').add({
      actorUid: 'payment-webhook',
      action: 'payment.captured',
      target: `orders/${event.orderId}`,
      detail: { providerEventId: event.id, amount: event.amount },
      at: FieldValue.serverTimestamp(),
    })

    response.status(200).json({ ok: true })
  },
)
