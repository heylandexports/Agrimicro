/**
 * Produce emoji + stock helpers for product cards.
 *
 * A card shows the uploaded photo when there is one and falls back to an emoji
 * picked from the crop name/category. This is presentation only — no product
 * data is substituted.
 */

import type { Product } from '../types'

/** Crop name keyword → emoji. First match wins, so specific names come first. */
const CROP_EMOJI: Array<[RegExp, string]> = [
  [/tomato|thakkali/i, '🍅'],
  [/spinach|keerai|palak/i, '🥬'],
  [/corn|maize|cholam|bhutta/i, '🌽'],
  [/carrot/i, '🥕'],
  [/onion|vengayam/i, '🧅'],
  [/potato|urulaikizhangu/i, '🥔'],
  [/brinjal|eggplant|kathirikai/i, '🍆'],
  [/chilli|chili|mirchi|milagai/i, '🌶️'],
  [/capsicum|bell pepper|kudaimilagai/i, '🫑'],
  [/cucumber|vellarikai/i, '🥒'],
  [/pumpkin|poosanikai/i, '🎃'],
  [/beans?|avarai/i, '🫘'],
  [/okra|ladies finger|vendakkai/i, '🌿'],
  [/cabbage|muttaikose/i, '🥬'],
  [/cauliflower|pookosu/i, '🥦'],
  [/banana|vazhai/i, '🍌'],
  [/mango|mangai/i, '🥭'],
  [/papaya|pappali/i, '🍈'],
  [/coconut|thengai/i, '🥥'],
  [/lemon|lime|elumichai/i, '🍋'],
  [/orange|sathukudi/i, '🍊'],
  [/apple/i, '🍎'],
  [/grape|thiratchai/i, '🍇'],
  [/guava|koyya/i, '🍐'],
  [/watermelon/i, '🍉'],
  [/pomegranate|mathulai/i, '🍎'],
  [/paddy|rice|nel|arisi/i, '🌾'],
  [/wheat|godhumai/i, '🌾'],
  [/millet|ragi|cumbu|thinai|kambu|samai|varagu/i, '🌾'],
  [/groundnut|peanut|verkadalai/i, '🥜'],
  [/sesame|gingelly|ellu/i, '🌰'],
  [/soybean|soya/i, '🫘'],
  [/turmeric|manjal/i, '🟡'],
  [/ginger|inji/i, '🫚'],
  [/garlic|poondu/i, '🧄'],
  [/pepper|milagu/i, '⚫'],
  [/cardamom|elakkai/i, '🌱'],
  [/sugarcane|karumbu/i, '🎋'],
  [/cotton|paruthi/i, '☁️'],
  [/flower|jasmine|malli|rose|roja/i, '🌸'],
  [/sapota|chikoo/i, '🥔'],
  [/tea|coffee/i, '🍃'],
  [/milk|dairy/i, '🥛'],
  [/honey|then/i, '🍯'],
  [/egg/i, '🥚'],
]

const CATEGORY_EMOJI: Record<string, string> = {
  Vegetables: '🥬',
  Fruits: '🍎',
  Grains: '🌾',
  Pulses: '🫘',
  Oilseeds: '🌰',
  Spices: '🌶️',
  Flowers: '🌸',
  'Organic produce': '🌱',
  'Other agricultural products': '🧺',
}

export function produceEmoji(product: Pick<Product, 'name' | 'variety' | 'category'>): string {
  const haystack = `${product.name} ${product.variety ?? ''}`
  for (const [pattern, emoji] of CROP_EMOJI) {
    if (pattern.test(haystack)) return emoji
  }
  return CATEGORY_EMOJI[product.category] ?? '🌱'
}

export type StockLevel = 'in' | 'low' | 'out'

/**
 * Stock level from live quantity. Below 10 units of stock counts as low; zero or
 * a sold-out listing counts as out.
 */
export function stockLevel(product: Pick<Product, 'quantityAvailable' | 'availability'>): StockLevel {
  if (product.availability === 'sold-out' || product.quantityAvailable <= 0) return 'out'
  if (product.quantityAvailable < 10) return 'low'
  return 'in'
}

export const STOCK_LABEL: Record<StockLevel, string> = {
  in: 'In Stock',
  low: 'Low Stock',
  out: 'Out of Stock',
}

export const STOCK_CLASS: Record<StockLevel, string> = {
  in: 'gg-stock gg-stock-in',
  low: 'gg-stock gg-stock-low',
  out: 'gg-stock gg-stock-out',
}

/**
 * The availability value a product should carry for a given quantity, so the
 * badge and the buyer-facing listing never disagree after a stock adjustment.
 */
export function availabilityForQuantity(
  quantity: number,
  current: Product['availability'],
): Product['availability'] {
  if (quantity <= 0) return 'sold-out'
  // A paused listing stays paused when stock is topped up.
  if (current === 'unavailable') return 'unavailable'
  return 'available'
}
