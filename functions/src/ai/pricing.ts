import { onCall, HttpsError } from 'firebase-functions/v2/https'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'
import { requireUid, asString, asNumber } from '../lib/guards.js'

/**
 * generatePricePrediction
 *
 * The browser already has a transparent, deterministic model (src/services/
 * pricing.ts) so the page works with no backend. This function exists for the
 * production path: it reads verified market observations from `marketPrices`
 * (populated by the scheduled AGMARKNET ingest) and returns a prediction that
 * is labelled `isIndicative: false` ONLY when enough recent observations
 * actually exist.
 *
 * It deliberately refuses to invent a price: with fewer than 3 observations in
 * the last 21 days it returns `insufficientData: true` and no number, and the
 * client keeps showing its own clearly-labelled indicative range.
 */

interface Observation {
  crop: string
  district: string
  unit: string
  modalPrice: number
  observedAt: number
}

const QUALITY_MULTIPLIER: Record<string, number> = { 'Grade A': 1.1, 'Grade B': 1, 'Grade C': 0.88 }

export const generatePricePrediction = onCall(
  { region: 'asia-south1', enforceAppCheck: true, cors: true, timeoutSeconds: 30 },
  async (request) => {
    const uid = requireUid(request)
    const crop = asString(request.data?.crop, 'crop', 80)
    const district = asString(request.data?.district, 'district', 80)
    const quality = ['Grade A', 'Grade B', 'Grade C'].includes(request.data?.quality)
      ? (request.data.quality as string)
      : 'Grade B'
    const quantity = asNumber(request.data?.quantity ?? 0, 'quantity')

    const since = Date.now() - 21 * 86_400_000
    const snapshot = await getFirestore()
      .collection('marketPrices')
      .where('crop', '==', crop)
      .where('district', '==', district)
      .limit(200)
      .get()

    const observations = snapshot.docs
      .map((doc) => doc.data() as Observation)
      .filter((row) => Number(row.observedAt) >= since && Number(row.modalPrice) > 0)
      .sort((a, b) => Number(a.observedAt) - Number(b.observedAt))

    if (observations.length < 3) {
      return {
        insufficientData: true,
        reason:
          'Fewer than three verified market observations for this crop and district in the last three weeks.',
        observedCount: observations.length,
        dataSource: 'marketPrices collection (AGMARKNET ingest)',
      }
    }

    const prices = observations.map((row) => Number(row.modalPrice))
    const mean = prices.reduce((sum, value) => sum + value, 0) / prices.length
    const firstHalf = prices.slice(0, Math.max(1, Math.floor(prices.length / 2)))
    const secondHalf = prices.slice(Math.floor(prices.length / 2))
    const firstMean = firstHalf.reduce((sum, value) => sum + value, 0) / firstHalf.length
    const secondMean = secondHalf.reduce((sum, value) => sum + value, 0) / secondHalf.length
    const trendPct = firstMean ? Math.round(((secondMean - firstMean) / firstMean) * 1000) / 10 : 0
    const qualityMultiplier = QUALITY_MULTIPLIER[quality] ?? 1
    // A large lot in one district reasonably implies local supply pressure.
    const supplyPressure = quantity > 500 ? 0.97 : quantity > 200 ? 0.99 : 1
    const recommended = Math.round(mean * qualityMultiplier * supplyPressure * 10) / 10
    const spread = Math.min(0.35, Math.max(0.08, (Math.max(...prices) - Math.min(...prices)) / (mean || 1)))
    const nearby = await getFirestore()
      .collection('marketPrices')
      .where('crop', '==', crop)
      .limit(200)
      .get()

    const recent = await getFirestore().collection('pricePredictions').add({
      farmerId: uid,
      crop,
      district,
      quality,
      quantity,
      recommendedPrice: recommended,
      minPrice: Math.round(recommended * (1 - spread) * 10) / 10,
      maxPrice: Math.round(recommended * (1 + spread * 0.85) * 10) / 10,
      trendPct,
      observedCount: observations.length,
      model: 'agmarknet-weighted mean v1',
      dataSource: 'marketPrices collection (AGMARKNET ingest)',
      isIndicative: false,
      createdAt: FieldValue.serverTimestamp(),
    })

    return {
      insufficientData: false,
      predictionId: recent.id,
      crop,
      district,
      quality,
      quantity,
      recommendedPrice: recommended,
      minPrice: Math.round(recommended * (1 - spread) * 10) / 10,
      maxPrice: Math.round(recommended * (1 + spread * 0.85) * 10) / 10,
      trendPct,
      observedCount: observations.length,
      dataSource: 'marketPrices collection (AGMARKNET ingest)',
      isIndicative: false,
      generatedAt: Date.now(),
      nearbyMarkets: nearby.docs
        .map((doc) => doc.data() as Observation)
        .filter((row) => row.district !== district)
        .slice(0, 6)
        .map((row) => ({ market: row.district, modalPrice: row.modalPrice, observedAt: row.observedAt })),
    }
  },
)

/** generateDemandForecast — aggregates real order history server-side. */
export const generateDemandForecast = onCall(
  { region: 'asia-south1', enforceAppCheck: true, cors: true, timeoutSeconds: 30 },
  async (request) => {
    const uid = requireUid(request)
    const district = asString(request.data?.district, 'district', 80)
    const crops: string[] = Array.isArray(request.data?.crops)
      ? request.data.crops.filter((crop: unknown): crop is string => typeof crop === 'string').slice(0, 12)
      : []

    const since = Date.now() - 90 * 86_400_000
    const orders = await getFirestore()
      .collection('orders')
      .where('farmerId', '==', uid)
      .limit(500)
      .get()

    const used = orders.docs
      .map((doc) => doc.data())
      .filter((row) => Number(row.createdAt) >= since && row.status !== 'cancelled')

    const counts = new Map<string, { orders: number; quantity: number }>()
    for (const row of used) {
      const key = String(row.productName ?? '')
      if (!key) continue
      const current = counts.get(key) ?? { orders: 0, quantity: 0 }
      counts.set(key, {
        orders: current.orders + 1,
        quantity: current.quantity + Number(row.quantity ?? 0),
      })
    }

    const rows = Array.from(counts.entries())
      .map(([crop, stat]) => ({
        crop,
        district,
        targetMarket: district,
        forecastPeriod: 'Next 7 days',
        ordersInWindow: stat.orders,
        orderedQuantity: stat.quantity,
        expectedDemandQuintal: Math.round(stat.quantity * 1.08),
        reliability: stat.orders >= 3 ? 'high' : stat.orders >= 1 ? 'medium' : 'low',
        basis: `${stat.orders} delivered or in-progress order(s) in the last 90 days.`,
      }))
      .filter((row) => crops.length === 0 || crops.some((crop) => crop.toLowerCase() === row.crop.toLowerCase()))

    if (!rows.length) {
      throw new HttpsError(
        'not-found',
        'No order history yet for this district, so a demand forecast would be invented. The client shows its own indicative district baseline instead.',
      )
    }

    return {
      generatedAt: Date.now(),
      district,
      rows,
      dataSource: 'orders collection, last 90 days',
      isIndicative: true,
    }
  },
)
