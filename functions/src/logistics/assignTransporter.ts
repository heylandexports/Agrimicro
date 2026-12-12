import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'
import { requireUid, asString, asNumber, audit } from '../lib/guards.js'

/**
 * assignTransporter — creates a transport assignment and re-prices the orders.
 *
 * The browser books a trip too (so the flow works in demo mode), but this is the
 * authoritative version: it re-validates that the partner is verified, that the
 * load fits the vehicle, and it recomputes the cost from the partner's own rate
 * rather than trusting a number sent from the client.
 */

const TONNES_PER_UNIT: Record<string, number> = {
  kg: 0.001,
  quintal: 0.1,
  tonne: 1,
  dozen: 0.002,
  bunch: 0.002,
  piece: 0.002,
  litre: 0.001,
}

export const assignTransporter = onCall(
  { region: 'asia-south1', enforceAppCheck: true, cors: true, timeoutSeconds: 60 },
  async (request) => {
    const uid = requireUid(request)
    const partnerId = asString(request.data?.partnerId, 'partnerId', 120)
    const orderIds: string[] = Array.isArray(request.data?.orderIds)
      ? request.data.orderIds.filter((id: unknown): id is string => typeof id === 'string').slice(0, 20)
      : []
    const pickupVillage = asString(request.data?.pickupVillage, 'pickupVillage', 120)
    const pickupDate = asString(request.data?.pickupDate, 'pickupDate', 20)
    const destinationCity = asString(request.data?.destinationCity, 'destinationCity', 80)
    const distanceKm = asNumber(request.data?.distanceKm, 'distanceKm')

    if (!orderIds.length) throw new HttpsError('invalid-argument', 'Select at least one order to move.')
    if (distanceKm <= 0 || distanceKm > 3000) {
      throw new HttpsError('invalid-argument', 'Enter a realistic road distance in kilometres.')
    }

    const db = getFirestore()
    const partnerSnapshot = await db.collection('transportPartners').doc(partnerId).get()
    if (!partnerSnapshot.exists) throw new HttpsError('not-found', 'That transporter does not exist.')
    const partner = partnerSnapshot.data() as Record<string, unknown>
    if (partner.verified !== true) {
      throw new HttpsError('failed-precondition', 'Only verified transport partners can be assigned.')
    }

    const orders = await db.getAll(...orderIds.map((id) => db.collection('orders').doc(id)))
    const owned = orders.filter((snapshot) => snapshot.exists && snapshot.data()?.farmerId === uid)
    if (owned.length !== orderIds.length) {
      throw new HttpsError('permission-denied', 'One or more of those orders does not belong to you.')
    }

    const loadTonnes = owned.reduce((sum, snapshot) => {
      const row = snapshot.data() as Record<string, unknown>
      const unit = String(row.unit ?? 'kg')
      return sum + Number(row.quantity ?? 0) * (TONNES_PER_UNIT[unit] ?? 0.002)
    }, 0)

    const capacity = Number(partner.capacityTons ?? 0)
    if (loadTonnes > capacity) {
      throw new HttpsError(
        'failed-precondition',
        `This load is ${loadTonnes.toFixed(2)} t but ${String(partner.vehicleType)} carries ${capacity} t.`,
      )
    }

    const rate = Number(partner.ratePerKmPerTon ?? 0)
    const estimatedCost = Math.round(distanceKm * rate * Math.max(loadTonnes, 0.5) * 100) / 100
    const perOrderShare = Math.round((estimatedCost / owned.length) * 100) / 100

    const assignmentRef = db.collection('transportAssignments').doc()
    const batch = db.batch()

    batch.set(assignmentRef, {
      farmerId: uid,
      orderIds,
      partnerId,
      partnerName: partner.name ?? '',
      vehicleType: partner.vehicleType ?? '',
      capacityTons: capacity,
      loadUsedTons: Math.round(loadTonnes * 100) / 100,
      pickupVillage,
      pickupDate,
      destinationCity,
      estimatedDistanceKm: distanceKm,
      estimatedCost,
      sharedWithFarmers: [],
      status: 'requested',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      updatedAtServer: FieldValue.serverTimestamp(),
    })

    for (const snapshot of owned) {
      const row = snapshot.data() as Record<string, unknown>
      batch.update(snapshot.ref, {
        transportId: assignmentRef.id,
        transportCharge: perOrderShare,
        totalAmount:
          Math.round((Number(row.goodsAmount ?? 0) + perOrderShare) * 100) / 100,
        status: 'pickup-scheduled',
        timeline: [
          ...(Array.isArray(row.timeline) ? row.timeline : []),
          {
            status: 'pickup-scheduled',
            at: Date.now(),
            note: `${String(partner.name)} booked for ${pickupDate} to ${destinationCity}.`,
            by: uid,
          },
        ],
        updatedAt: Date.now(),
      })
    }

    await batch.commit()

    await audit({
      actorUid: uid,
      action: 'logistics.assignTransporter',
      target: `transportAssignments/${assignmentRef.id}`,
      detail: { partnerId, orderIds, estimatedCost },
    })

    return { assignmentId: assignmentRef.id, loadTonnes, estimatedCost, perOrderShare }
  },
)
