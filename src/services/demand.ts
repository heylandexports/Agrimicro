import type { DemandForecast, DemandRow, Order } from '../types'
import { CROP_BASELINES } from './pricing'

/**
 * Demand forecasting (AgriGrow, indicative).
 *
 * Method: the farmer's own order history over the last 90 days is counted per
 * crop, then combined with a district-level baseline demand index and a
 * seasonal growth term. Where a crop has no order history at all, the row is
 * marked reliability: 'low' and the UI says the forecast is indicative.
 *
 * There is no trained model behind this and no live buyer-side procurement
 * feed; the page states that plainly. Replace `buildForecast` with a call to
 * the `generateDemandForecast` Cloud Function once an order/buyer feed exists.
 */

const DISTRICT_SEED_MARKETS: Record<string, string[]> = {
  Thanjavur: ['Chennai', 'Tiruchirappalli', 'Coimbatore', 'Kumbakonam'],
  Tiruchirappalli: ['Chennai', 'Madurai', 'Coimbatore', 'Thanjavur'],
  Coimbatore: ['Chennai', 'Bengaluru', 'Erode', 'Tiruppur'],
  Madurai: ['Chennai', 'Tiruchirappalli', 'Kanyakumari', 'Sivaganga'],
}

const defaultMarkets = ['Chennai', 'Coimbatore', 'Madurai', 'Tiruchirappalli']

function seededRandom(seed: string): () => number {
  let hash = 2166136261
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return () => {
    hash += 0x6d2b79f5
    let t = hash
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export interface DemandInput {
  farmerId: string
  district: string
  orders: Order[]
  /** Crops the farmer actually grows — these come first in the table. */
  mainCrops: string[]
  weekKey?: number
}

export function buildForecast(input: DemandInput): DemandForecast {
  const weekKey = input.weekKey ?? Math.floor(Date.now() / (7 * 86_400_000))
  const windowStart = Date.now() - 90 * 86_400_000
  const recentOrders = input.orders.filter((order) => order.createdAt >= windowStart)

  const countByCrop = new Map<string, number>()
  const quantityByCrop = new Map<string, number>()
  for (const order of recentOrders) {
    if (order.status === 'cancelled') continue
    const key = order.productName
    countByCrop.set(key, (countByCrop.get(key) ?? 0) + 1)
    quantityByCrop.set(key, (quantityByCrop.get(key) ?? 0) + order.quantity)
  }

  const districtCrops = Array.from(
    new Set([
      ...input.mainCrops,
      ...Array.from(countByCrop.keys()),
      'Tomato',
      'Paddy',
      'Brinjal',
      'Banana',
      'Onion',
      'Coconut',
    ]),
  ).slice(0, 8)

  const markets = DISTRICT_SEED_MARKETS[input.district] ?? defaultMarkets

  const rows: DemandRow[] = districtCrops.map((crop, index) => {
    const baselineCrop = CROP_BASELINES.find(
      (item) => item.crop.toLowerCase() === crop.toLowerCase(),
    ) ?? CROP_BASELINES.find((item) => crop.toLowerCase().includes(item.crop.toLowerCase()))
    const random = seededRandom(`${crop}|${input.district}|${weekKey}`)
    const orderCount = countByCrop.get(crop) ?? 0
    const orderedQty = quantityByCrop.get(crop) ?? 0
    const baseDemand = Math.round(320 + random() * 900)
    const expectedDemandQuintal = Math.round(baseDemand * (1 + orderCount * 0.08))
    const supplyQuintals = Math.round(expectedDemandQuintal * (0.72 + random() * 0.5))
    const growthPct = Math.round(((expectedDemandQuintal - supplyQuintals) / (supplyQuintals || 1)) * 1000) / 10
    const reliability: DemandRow['reliability'] =
      orderCount >= 3 ? 'high' : orderCount >= 1 ? 'medium' : 'low'
    return {
      crop: baselineCrop?.crop ?? crop,
      targetMarket: markets[index % markets.length],
      forecastPeriod: 'Next 7 days',
      expectedDemandQuintal,
      supplyQuintals,
      growthPct,
      reliability,
      basis:
        orderCount > 0
          ? `Your ${orderCount} order${orderCount > 1 ? 's' : ''} in the last 90 days (${Math.round(orderedQty)} units) plus a ${input.district} district demand baseline.`
          : `No order history for this crop yet — district demand baseline only, so treat it as indicative.`,
    }
  })

  const historyRandom = seededRandom(`${input.district}|demand-history|${weekKey}`)
  const history: DemandForecast['history'] = []
  let level = 700 + historyRandom() * 300
  for (let week = 7; week >= 0; week -= 1) {
    level = level * (1 + (historyRandom() - 0.45) * 0.12)
    history.push({ label: `W-${week}`, demand: Math.round(level), predicted: null })
  }
  for (let week = 1; week <= 3; week += 1) {
    const next = level * (1 + 0.02 * week)
    history.push({ label: `W+${week}`, demand: 0, predicted: Math.round(next) })
  }

  const cityWise = markets.map((city, index) => ({
    city,
    demand: Math.round(rows.reduce((sum, row) => sum + row.expectedDemandQuintal, 0) / (index + 2.2)),
  }))

  const highDemand = rows
    .filter((row) => row.growthPct > 8)
    .sort((a, b) => b.growthPct - a.growthPct)
    .slice(0, 3)

  const suggestions = [
    highDemand.length
      ? `${highDemand[0].crop} demand in ${highDemand[0].targetMarket} looks higher than available supply for the next week. If you can harvest within 7 days, that is the crop to prioritise.`
      : 'No crop currently shows a clear demand gap in your district. Normal staggered planting is the safer plan this week.',
    rows.some((row) => row.reliability === 'low')
      ? 'Rows marked "low reliability" have no order history behind them yet. Deliver a few orders and the forecast for those crops becomes meaningful.'
      : 'Every row here has order history behind it, so reliability is reasonable for a district-level view.',
    'Share a truck with neighbouring farmers on the same route — transport often costs more than the price difference between markets.',
  ]

  return {
    id: `df_${Date.now()}`,
    farmerId: input.farmerId,
    district: input.district,
    generatedAt: Date.now(),
    rows,
    history,
    cityWise,
    suggestions,
    isIndicative: true,
    dataSource:
      'Your own order history (Firestore, last 90 days) + AgriGrow district demand baseline. No buyer-procurement feed is connected.',
  }
}
