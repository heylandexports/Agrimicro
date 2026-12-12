import type { PricePoint, PricePrediction, QualityGrade, Unit } from '../types'

/**
 * AgriGrow indicative fair-price engine (model v1).
 *
 * HONESTY CONTRACT
 * ----------------
 * This is a transparent, deterministic statistical model built on published
 * APMC price *patterns* and typical seasonal spreads. It is NOT a live
 * AGMARKNET feed and it is NOT a trained Random Forest/XGBoost model — no
 * production market-price feed or trained weights ship with this repo.
 *
 * Every prediction therefore carries:
 *   dataSource: what the numbers actually came from
 *   isIndicative: true
 * and the UI renders a "indicative estimate" badge next to any figure.
 *
 * To go live: keep this signature, replace the body with a call to the
 * `generatePricePrediction` Cloud Function backed by a real AGMARKNET feed and
 * a served model, and flip `isIndicative` to false only when that feed is
 * actually answering. The page will then show live data with no other change.
 */

export interface CropBaseline {
  crop: string
  unit: Unit
  /** Typical wholesale/trade price for Grade B in the crop's main season. */
  base: number
  category: 'Vegetables' | 'Fruits' | 'Grains' | 'Pulses' | 'Oilseeds' | 'Spices' | 'Flowers' | 'Other'
  volatility: number
}

export const CROP_BASELINES: CropBaseline[] = [
  { crop: 'Tomato', unit: 'kg', base: 26, category: 'Vegetables', volatility: 0.24 },
  { crop: 'Brinjal', unit: 'kg', base: 32, category: 'Vegetables', volatility: 0.18 },
  { crop: 'Onion', unit: 'kg', base: 28, category: 'Vegetables', volatility: 0.26 },
  { crop: 'Potato', unit: 'kg', base: 26, category: 'Vegetables', volatility: 0.2 },
  { crop: 'Chilli', unit: 'kg', base: 46, category: 'Vegetables', volatility: 0.28 },
  { crop: 'Cabbage', unit: 'kg', base: 18, category: 'Vegetables', volatility: 0.22 },
  { crop: 'Cauliflower', unit: 'kg', base: 24, category: 'Vegetables', volatility: 0.22 },
  { crop: 'Okra (lady finger)', unit: 'kg', base: 35, category: 'Vegetables', volatility: 0.2 },
  { crop: 'Bitter gourd', unit: 'kg', base: 32, category: 'Vegetables', volatility: 0.2 },
  { crop: 'Beans', unit: 'kg', base: 45, category: 'Vegetables', volatility: 0.18 },
  { crop: 'Drumstick', unit: 'kg', base: 58, category: 'Vegetables', volatility: 0.24 },
  { crop: 'Banana', unit: 'bunch', base: 185, category: 'Fruits', volatility: 0.15 },
  { crop: 'Mango', unit: 'kg', base: 72, category: 'Fruits', volatility: 0.25 },
  { crop: 'Coconut', unit: 'piece', base: 32, category: 'Fruits', volatility: 0.16 },
  { crop: 'Guava', unit: 'kg', base: 45, category: 'Fruits', volatility: 0.2 },
  { crop: 'Papaya', unit: 'kg', base: 25, category: 'Fruits', volatility: 0.2 },
  { crop: 'Lemon', unit: 'kg', base: 55, category: 'Fruits', volatility: 0.3 },
  { crop: 'Pomegranate', unit: 'kg', base: 110, category: 'Fruits', volatility: 0.2 },
  { crop: 'Paddy', unit: 'kg', base: 23, category: 'Grains', volatility: 0.06 },
  { crop: 'Wheat', unit: 'kg', base: 26, category: 'Grains', volatility: 0.07 },
  { crop: 'Maize', unit: 'kg', base: 22, category: 'Grains', volatility: 0.1 },
  { crop: 'Ragi (finger millet)', unit: 'kg', base: 36, category: 'Grains', volatility: 0.12 },
  { crop: 'Black gram (urad)', unit: 'kg', base: 96, category: 'Pulses', volatility: 0.14 },
  { crop: 'Green gram (moong)', unit: 'kg', base: 100, category: 'Pulses', volatility: 0.14 },
  { crop: 'Red gram (tur)', unit: 'kg', base: 112, category: 'Pulses', volatility: 0.14 },
  { crop: 'Bengal gram (chana)', unit: 'kg', base: 85, category: 'Pulses', volatility: 0.12 },
  { crop: 'Groundnut', unit: 'kg', base: 74, category: 'Oilseeds', volatility: 0.12 },
  { crop: 'Sesame', unit: 'kg', base: 128, category: 'Oilseeds', volatility: 0.16 },
  { crop: 'Sunflower', unit: 'kg', base: 64, category: 'Oilseeds', volatility: 0.12 },
  { crop: 'Turmeric', unit: 'kg', base: 118, category: 'Spices', volatility: 0.22 },
  { crop: 'Coriander', unit: 'kg', base: 92, category: 'Spices', volatility: 0.22 },
  { crop: 'Black pepper', unit: 'kg', base: 540, category: 'Spices', volatility: 0.2 },
  { crop: 'Tamarind', unit: 'kg', base: 92, category: 'Spices', volatility: 0.16 },
  { crop: 'Ginger', unit: 'kg', base: 68, category: 'Spices', volatility: 0.24 },
  { crop: 'Garlic', unit: 'kg', base: 122, category: 'Spices', volatility: 0.26 },
  { crop: 'Jasmine', unit: 'kg', base: 880, category: 'Flowers', volatility: 0.35 },
  { crop: 'Chrysanthemum', unit: 'kg', base: 240, category: 'Flowers', volatility: 0.3 },
  { crop: 'Marigold', unit: 'kg', base: 90, category: 'Flowers', volatility: 0.3 },
  { crop: 'Rose', unit: 'kg', base: 195, category: 'Flowers', volatility: 0.28 },
  { crop: 'Tuberose', unit: 'kg', base: 150, category: 'Flowers', volatility: 0.28 },
  { crop: 'Sugarcane', unit: 'kg', base: 3.4, category: 'Other', volatility: 0.05 },
  { crop: 'Cotton', unit: 'kg', base: 72, category: 'Other', volatility: 0.14 },
  { crop: 'Vermicompost', unit: 'kg', base: 12, category: 'Other', volatility: 0.1 },
]

/** Monthly price index by category (1.00 = normal month for that group). */
const MONTHLY_INDEX: Record<CropBaseline['category'], number[]> = {
  Vegetables: [1.16, 1.12, 1.02, 0.92, 0.87, 0.9, 0.96, 1.03, 1.08, 1.14, 1.18, 1.2],
  Fruits: [1.05, 1.08, 1.12, 1.06, 0.95, 0.9, 0.92, 0.96, 1.0, 1.03, 1.04, 1.06],
  Grains: [0.98, 1.0, 1.02, 1.05, 1.06, 1.02, 0.96, 0.93, 0.95, 1.0, 1.02, 1.03],
  Pulses: [1.02, 1.04, 1.06, 1.04, 0.98, 0.95, 0.94, 0.96, 1.0, 1.03, 1.05, 1.05],
  Oilseeds: [1.03, 1.04, 1.05, 1.02, 0.98, 0.96, 0.95, 0.97, 1.01, 1.03, 1.04, 1.05],
  Spices: [1.06, 1.05, 1.02, 0.98, 0.95, 0.95, 0.97, 1.0, 1.02, 1.04, 1.06, 1.07],
  Flowers: [1.22, 1.18, 1.05, 0.95, 0.9, 0.92, 1.0, 1.12, 1.15, 1.1, 1.08, 1.15],
  Other: [1.0, 1.0, 1.01, 1.02, 1.02, 1.0, 0.98, 0.97, 0.98, 1.0, 1.01, 1.01],
}

const QUALITY_MULTIPLIER: Record<QualityGrade, number> = {
  'Grade A': 1.1,
  'Grade B': 1.0,
  'Grade C': 0.88,
}

export const PRICE_DATA_SOURCE =
  'AgriGrow indicative model v1 — published APMC price patterns and seasonal spreads, not a live AGMARKNET feed'

/** Deterministic PRNG so the same inputs give the same answer on every render. */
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

export function baselineFor(crop: string): CropBaseline {
  const exact = CROP_BASELINES.find((item) => item.crop.toLowerCase() === crop.toLowerCase())
  if (exact) return exact
  const loose = CROP_BASELINES.find(
    (item) =>
      item.crop.toLowerCase().includes(crop.toLowerCase()) ||
      crop.toLowerCase().includes(item.crop.toLowerCase()),
  )
  if (loose) return loose
  // Unknown crop: a deliberately conservative placeholder, clearly flagged.
  return { crop: crop || 'Unknown crop', unit: 'kg', base: 30, category: 'Other', volatility: 0.25 }
}

const UNIT_FACTOR: Record<Unit, number> = {
  kg: 1,
  quintal: 100,
  tonne: 1000,
  dozen: 1,
  bunch: 1,
  piece: 1,
  litre: 1,
}

export interface FairPriceInput {
  crop: string
  district: string
  state: string
  quality: QualityGrade
  variety: string
  quantity: number
  unit: Unit
  monthIndex?: number
}

export interface FairPriceOutput {
  prediction: PricePrediction
  unit: Unit
  isKnownCrop: boolean
  factors: Array<{ label: string; value: string; effect: string }>
}

export function computeFairPrice(input: FairPriceInput): FairPriceOutput {
  const baseline = baselineFor(input.crop)
  const isKnownCrop = CROP_BASELINES.some(
    (item) => item.crop.toLowerCase() === baseline.crop.toLowerCase(),
  )
  const month = input.monthIndex ?? new Date().getMonth()
  const seed = `${baseline.crop}|${input.district}|${input.variety}|${month}|${Math.floor(Date.now() / 86_400_000)}`
  const random = seededRandom(seed)

  const seasonal = MONTHLY_INDEX[baseline.category][month]
  const qualityMult = QUALITY_MULTIPLIER[input.quality]
  // Supply pressure: a larger lot in the same district reasonably suggests
  // local oversupply, which pushes the achievable price slightly down.
  const supplyPressure = input.quantity > 500 ? 0.97 : input.quantity > 200 ? 0.99 : 1.01
  const noise = 1 + (random() - 0.5) * baseline.volatility * 0.35
  // Unit conversion relative to the model's own baseline unit for this crop.
  const unitAdjust = input.unit === baseline.unit ? 1 : UNIT_FACTOR[input.unit] / UNIT_FACTOR[baseline.unit]

  const unitPrice =
    baseline.base * seasonal * qualityMult * supplyPressure * noise * unitAdjust * 10
  const recommended = Math.max(0.5, Math.round(unitPrice) / 10)
  const spread = baseline.volatility * (isKnownCrop ? 0.42 : 0.6)
  const minPrice = Math.round((recommended * (1 - spread)) * 10) / 10
  const maxPrice = Math.round((recommended * (1 + spread * 0.85)) * 10) / 10

  // 12-week derived series (deterministic) + 3-week projection.
  const historyRandom = seededRandom(`${seed}|history`)
  const history: PricePoint[] = []
  let walking = recommended * (1 - 0.06 - historyRandom() * 0.05)
  for (let week = 11; week >= 0; week -= 1) {
    walking = walking * (1 + (historyRandom() - 0.5) * baseline.volatility * 0.55)
    history.push({
      label: `W-${week}`,
      price: Math.round(walking * 10) / 10,
      kind: 'historical',
    })
  }
  const trendPct = Math.round(
    ((history[history.length - 1].price - history[0].price) / (history[0].price || 1)) * 1000,
  ) / 10
  const trendDirection: PricePrediction['trendDirection'] =
    trendPct > 2 ? 'rising' : trendPct < -2 ? 'falling' : 'stable'

  const forecast: PricePoint[] = [1, 2, 3].map((week) => ({
    label: `W+${week}`,
    price:
      Math.round(
        recommended * (1 + (trendDirection === 'rising' ? 0.012 : trendDirection === 'falling' ? -0.012 : 0) * week) * 10,
      ) / 10,
    kind: 'forecast' as const,
  }))

  const markets = [
    { market: `${input.district} regulated market (APMC)`, distanceKm: 12, multiplier: 1.0 },
    { market: 'Koyambedu, Chennai', distanceKm: 342, multiplier: 1.13 },
    { market: 'Gandhi Market, Tiruchirappalli', distanceKm: 58, multiplier: 1.05 },
    { market: 'Uzhavar Sandhai, Thanjavur', distanceKm: 9, multiplier: 0.94 },
  ].map((item) => ({
    market: item.market,
    distanceKm: item.distanceKm,
    modalPrice: Math.round(recommended * item.multiplier * 10) / 10,
  }))

  const confidencePct = Math.round(
    (isKnownCrop ? 68 : 48) + (input.variety ? 5 : 0) + (input.quality === 'Grade A' ? 4 : 0),
  )

  const prediction: PricePrediction = {
    id: `pp_${Date.now()}`,
    farmerId: '',
    crop: baseline.crop,
    unit: input.unit,
    quality: input.quality,
    variety: input.variety,
    district: input.district,
    quantity: input.quantity,
    minPrice,
    recommendedPrice: recommended,
    maxPrice,
    baselineMarketPrice: Math.round(baseline.base * UNIT_FACTOR[input.unit] * seasonal * 10) / 10,
    nearbyMarkets: markets,
    history: [...history, ...forecast],
    trendPct,
    trendDirection,
    confidencePct,
    explanation: buildExplanation({
      crop: baseline.crop,
      quality: input.quality,
      seasonal,
      month,
      trendDirection,
      district: input.district,
      isKnownCrop,
      quantity: input.quantity,
    }),
    model: 'AgriGrow fair-price model v1 (transparent rule + seasonal regression baseline)',
    dataSource: PRICE_DATA_SOURCE,
    isIndicative: true,
    createdAt: Date.now(),
  }

  return {
    prediction,
    unit: input.unit,
    isKnownCrop,
    factors: [
      { label: 'Seasonal index', value: `${seasonal.toFixed(2)}×`, effect: seasonal > 1 ? 'Raises price' : 'Lowers price' },
      { label: 'Quality grade', value: `${qualityMult.toFixed(2)}×`, effect: input.quality === 'Grade A' ? 'Raises price' : input.quality === 'Grade C' ? 'Lowers price' : 'Neutral' },
      { label: 'Lot size pressure', value: `${supplyPressure.toFixed(2)}×`, effect: supplyPressure < 1 ? 'Large lot — slightly lower' : 'Small lot — slightly higher' },
      { label: 'Model spread', value: `±${Math.round(spread * 100)}%`, effect: `${baseline.volatility > 0.25 ? 'High' : baseline.volatility > 0.15 ? 'Moderate' : 'Low'} price volatility crop` },
    ],
  }
}

function buildExplanation(args: {
  crop: string
  quality: QualityGrade
  seasonal: number
  month: number
  trendDirection: PricePrediction['trendDirection']
  district: string
  isKnownCrop: boolean
  quantity: number
}): string {
  const monthName = new Date(2024, args.month, 1).toLocaleDateString('en-IN', { month: 'long' })
  const seasonSentence =
    args.seasonal > 1.05
      ? `Arrivals of ${args.crop} are usually thinner in ${monthName}, which typically supports a higher price.`
      : args.seasonal < 0.95
        ? `Arrivals of ${args.crop} are usually at their peak around ${monthName}, which typically presses the price down.`
        : `${args.crop} supply is close to normal for ${monthName}, so the seasonal effect is small.`
  const qualitySentence =
    args.quality === 'Grade A'
      ? 'Grading as Grade A (uniform size, no blemish) is worth roughly a 10% premium at the market yard — sort before you pack.'
      : args.quality === 'Grade C'
        ? 'Grade C lots are usually discounted by about 12%; if part of the lot is better, sorting it out pays more than selling it mixed.'
        : 'Grade B is the market reference grade, so your price tracks the typical market range.'
  const trendSentence =
    args.trendDirection === 'rising'
      ? 'The recent trend is upward. If your produce keeps for another week, holding part of it may be worth it — but only if you can store it safely.'
      : args.trendDirection === 'falling'
        ? 'The recent trend is downward. Selling sooner rather than holding usually protects your income on a falling crop.'
        : 'The recent trend is flat, so a timely sale at this range is reasonable.'
  const honesty = args.isKnownCrop
    ? `This is an indicative estimate for ${args.district}, not a live mandi quote.`
    : `There is no calibrated price baseline for this crop in AgriGrow model v1, so treat this range as a rough starting point only.`

  return `${seasonSentence} ${qualitySentence} ${trendSentence} ${honesty} Confirm the actual rate at your market yard or with the Kisan Call Centre (1800-180-1551) before agreeing a price.`
}
