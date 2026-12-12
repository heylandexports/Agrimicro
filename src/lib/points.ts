/**
 * Farmer points — derived, never stored.
 *
 * There is no `points` collection. Points are computed from records that already
 * exist in Firestore (listings, delivered orders and profile completion), so the
 * number on the dashboard always matches the farmer's real activity and cannot
 * drift from the database. Nothing here is sampled or invented.
 */

import type { FarmerProfile, Order, Product } from '../types'

export const POINTS_RULES = {
  perActiveListing: 10,
  perDeliveredOrder: 50,
  perCompletedProfilePercent: 2,
} as const

/** Points needed to move up one level. */
export const POINTS_PER_LEVEL = 250

export interface PointsSummary {
  total: number
  level: number
  /** Points earned inside the current level. */
  intoLevel: number
  toNextLevel: number
  /** 0–100, for the progress bar. */
  progressPct: number
  fromListings: number
  fromOrders: number
  fromProfile: number
}

export function computePoints(args: {
  products: Product[]
  orders: Order[]
  profile: FarmerProfile | null
}): PointsSummary {
  const activeListings = args.products.filter((product) => product.availability === 'available').length
  const delivered = args.orders.filter((order) => order.status === 'delivered').length
  const completion = Math.max(0, Math.min(100, args.profile?.profileCompletion ?? 0))

  const fromListings = activeListings * POINTS_RULES.perActiveListing
  const fromOrders = delivered * POINTS_RULES.perDeliveredOrder
  const fromProfile = completion * POINTS_RULES.perCompletedProfilePercent
  const total = fromListings + fromOrders + fromProfile

  const level = Math.floor(total / POINTS_PER_LEVEL) + 1
  const intoLevel = total % POINTS_PER_LEVEL

  return {
    total,
    level,
    intoLevel,
    toNextLevel: POINTS_PER_LEVEL - intoLevel,
    progressPct: Math.round((intoLevel / POINTS_PER_LEVEL) * 100),
    fromListings,
    fromOrders,
    fromProfile,
  }
}

/** Short, plain-language explanation of where the number comes from. */
export function pointsBasis(summary: PointsSummary): string {
  return `${summary.fromListings} from active listings · ${summary.fromOrders} from delivered orders · ${summary.fromProfile} from profile completion`
}
