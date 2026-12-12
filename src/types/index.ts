/* ==========================================================================
   AgriGrow — shared domain types
   Field names mirror the Firestore collections documented in README.md and
   firebase/firestore.indexes.json. Timestamps are stored as epoch milliseconds
   (numbers) so they sort/index cleanly and survive JSON round-trips in the
   emulator + demo fallback identically.
   ========================================================================== */

export type LanguageCode = 'en' | 'ta'
export type Role = 'farmer' | 'buyer' | 'admin'

export const PRODUCT_CATEGORIES = [
  'Vegetables',
  'Fruits',
  'Grains',
  'Pulses',
  'Oilseeds',
  'Spices',
  'Flowers',
  'Organic produce',
  'Other agricultural products',
] as const
export type ProductCategory = (typeof PRODUCT_CATEGORIES)[number]

export const UNITS = ['kg', 'quintal', 'tonne', 'dozen', 'bunch', 'piece', 'litre'] as const
export type Unit = (typeof UNITS)[number]

export const QUALITY_GRADES = ['Grade A', 'Grade B', 'Grade C'] as const
export type QualityGrade = (typeof QUALITY_GRADES)[number]

export type AvailabilityStatus = 'available' | 'sold-out' | 'unavailable'

/* ------------------------------- users ---------------------------------- */
export interface NotificationPrefs {
  order: boolean
  payment: boolean
  pickup: boolean
  weather: boolean
  disaster: boolean
  price: boolean
  demand: boolean
  scheme: boolean
  voucher: boolean
  community: boolean
  emergency: boolean
  /** Channel switches — push/email/SMS only fire where a provider is wired up. */
  push: boolean
  email: boolean
  sms: boolean
}

export interface UserDoc {
  uid: string
  farmerId: string
  fullName: string
  email: string
  mobile: string
  role: Role
  language: LanguageCode
  state: string
  district: string
  village: string
  address: string
  emailVerified: boolean
  phoneVerified: boolean
  photoURL?: string
  /** Only set when the browser registered successfully for FCM push. */
  fcmToken?: string
  notificationPrefs?: Partial<NotificationPrefs>
  /** Farmers this user has blocked from their community feed. */
  blockedUsers?: string[]
  createdAt: number
  updatedAt: number
}

/* --------------------------- farmerProfiles ----------------------------- */
export type IrrigationType =
  | 'Rain-fed'
  | 'Canal'
  | 'Borewell'
  | 'Drip irrigation'
  | 'Sprinkler'
  | 'Tank / pond'
  | ''

export type FarmingMethod = 'Conventional' | 'Organic' | 'Natural farming' | 'Mixed' | ''

export interface FarmLocation {
  village: string
  district: string
  state: string
  pincode?: string
  latitude?: number
  longitude?: number
}

export interface FarmerProfile {
  id: string // === uid
  uid: string
  farmerId: string
  fullName: string
  photoURL?: string
  farmName: string
  farmLocation: FarmLocation
  farmSizeAcres: number | null
  landOwnership: 'Owned' | 'Leased' | 'Shared / joint' | 'Not disclosed' | ''
  mainCrops: string[]
  irrigationType: IrrigationType
  farmingMethod: FarmingMethod
  preferredCategories: ProductCategory[]
  /** Optional — only requested when the farmer actually needs payouts. */
  bankDetails: {
    accountHolder: string
    accountNumberLast4: string
    ifsc: string
  } | null
  annualIncomeInr: number | null
  farmerCategory: 'Small / marginal' | 'Semi-medium' | 'Medium' | 'Large' | ''
  verificationStatus: 'unverified' | 'pending' | 'verified'
  profileCompletion: number
  createdAt: number
  updatedAt: number
}

/* ------------------------------- products ------------------------------- */
export interface Product {
  id: string
  farmerId: string
  productCode: string
  name: string
  category: ProductCategory
  variety: string
  images: string[]
  quantityAvailable: number
  unit: Unit
  expectedHarvestDate: string
  actualHarvestDate: string
  expectedPrice: number
  quality: QualityGrade
  cultivationMethod: string
  farmLocation: string
  description: string
  organicCertification: string
  availability: AvailabilityStatus
  soldQuantity: number
  createdAt: number
  updatedAt: number
}

/* -------------------------------- orders -------------------------------- */
export type OrderStatus =
  | 'new'
  | 'pending-confirmation'
  | 'accepted'
  | 'preparing'
  | 'pickup-scheduled'
  | 'in-transit'
  | 'delivered'
  | 'cancelled'

export type PaymentStatus = 'pending' | 'advance-paid' | 'paid' | 'refunded'

export interface OrderTimelineEntry {
  status: OrderStatus | 'created' | 'rejected'
  at: number
  note?: string
  by: string
}

export interface Order {
  id: string
  orderNumber: string
  farmerId: string
  productId: string
  productName: string
  batchId?: string
  buyer: {
    name: string
    type: 'Consumer' | 'Business buyer' | 'Retailer' | 'Exporter'
    mobile?: string
    address?: string
  }
  quantity: number
  unit: Unit
  pricePerUnit: number
  goodsAmount: number
  transportCharge: number
  totalAmount: number
  currency: 'INR'
  deliveryAddress: string
  paymentStatus: PaymentStatus
  status: OrderStatus
  transportId?: string
  timeline: OrderTimelineEntry[]
  cancelReason?: string
  createdAt: number
  updatedAt: number
}

/* ------------------------------- logistics ------------------------------ */
export interface TransportPartner {
  id: string
  name: string
  phone: string
  vehicleType: string
  capacityTons: number
  serviceDistricts: string[]
  ratePerKmPerTon: number
  rating: number
  verified: boolean
}

export interface TransportAssignment {
  id: string
  farmerId: string
  orderIds: string[]
  partnerId: string
  partnerName: string
  vehicleType: string
  capacityTons: number
  loadUsedTons: number
  pickupVillage: string
  pickupDate: string
  destinationCity: string
  estimatedDistanceKm: number
  estimatedCost: number
  sharedWithFarmers: string[]
  status: 'requested' | 'assigned' | 'pickup-scheduled' | 'in-transit' | 'delivered' | 'cancelled'
  createdAt: number
  updatedAt: number
}

/* --------------------------- price prediction --------------------------- */
export interface PricePoint {
  label: string
  price: number
  kind: 'historical' | 'forecast'
}

export interface PricePrediction {
  id: string
  farmerId: string
  crop: string
  unit: Unit
  quality: QualityGrade
  variety: string
  district: string
  quantity: number
  minPrice: number
  recommendedPrice: number
  maxPrice: number
  baselineMarketPrice: number
  nearbyMarkets: { market: string; distanceKm: number; modalPrice: number }[]
  /** 12 weeks of derived history followed by 3 projected weeks. */
  history: PricePoint[]
  trendPct: number
  trendDirection: 'rising' | 'falling' | 'stable'
  confidencePct: number
  explanation: string
  model: string
  dataSource: string
  isIndicative: boolean
  createdAt: number
}

/* --------------------------- demand forecast ---------------------------- */
export interface DemandRow {
  crop: string
  targetMarket: string
  forecastPeriod: string
  expectedDemandQuintal: number
  supplyQuintals: number
  growthPct: number
  reliability: 'high' | 'medium' | 'low'
  basis: string
}

export interface DemandForecast {
  id: string
  farmerId: string
  district: string
  generatedAt: number
  rows: DemandRow[]
  history: { label: string; demand: number; predicted: number | null }[]
  cityWise: { city: string; demand: number }[]
  suggestions: string[]
  isIndicative: boolean
  dataSource: string
}

/* -------------------------------- weather ------------------------------- */
export interface WeatherDay {
  date: string
  dayLabel: string
  code: number
  condition: string
  tempMax: number
  tempMin: number
  rainProbability: number
  rainMm: number
  windKph: number
}

export interface WeatherSnapshot {
  placeName: string
  district: string
  state: string
  latitude: number
  longitude: number
  fetchedAt: number
  source: string
  current: {
    temperature: number
    apparentTemperature: number
    humidity: number
    windKph: number
    condition: string
    code: number
    rainProbability: number
    sunriseIso?: string
    sunsetIso?: string
  }
  daily: WeatherDay[]
}

export type AlertSeverity = 'info' | 'watch' | 'warning' | 'severe'

export interface WeatherAlert {
  id: string
  type: 'Heavy rain' | 'Drought' | 'Storm' | 'Cyclone' | 'Heat' | 'Cold' | 'Wind'
  severity: AlertSeverity
  headline: string
  detail: string
  advice: string[]
  source: 'AgriGrow rule engine' | 'Official weather warning'
  district: string
  createdAt: number
}

/* --------------------------- disaster / emergency ----------------------- */
export type DisasterType =
  | 'Flood'
  | 'Drought'
  | 'Cyclone'
  | 'Heavy rainfall'
  | 'Pest outbreak'
  | 'Crop damage'
  | 'Other'

export interface DisasterReport {
  id: string
  farmerId: string
  farmerName: string
  disasterType: DisasterType
  affectedCrop: string
  affectedAreaAcres: number
  description: string
  incidentDate: string
  images: string[]
  location: string
  district: string
  state: string
  status: 'submitted' | 'under-review' | 'forwarded' | 'closed'
  createdAt: number
  updatedAt: number
}

export const EMERGENCY_TYPES = [
  'Flood damage',
  'Crop damage',
  'Livestock emergency',
  'Irrigation failure',
  'Equipment breakdown',
  'Urgent agricultural assistance',
  'Other emergency',
] as const
export type EmergencyType = (typeof EMERGENCY_TYPES)[number]

export type EmergencyStatus =
  | 'submitted'
  | 'under-review'
  | 'assistance-assigned'
  | 'in-progress'
  | 'resolved'

export interface EmergencyRequest {
  id: string
  farmerId: string
  farmerName: string
  contactPhone: string
  type: EmergencyType
  description: string
  images: string[]
  location: string
  district: string
  state: string
  status: EmergencyStatus
  assignedTo?: string
  updates: { at: number; status: EmergencyStatus; note: string }[]
  /** True only when a real authority integration acknowledged the request. */
  routedToAuthority: boolean
  createdAt: number
  updatedAt: number
}

/* ------------------------------- community ------------------------------ */
export const COMMUNITY_CATEGORIES = [
  'Crop cultivation',
  'Organic farming',
  'Fertilizers',
  'Irrigation',
  'Pest management',
  'Market prices',
  'Agricultural technology',
  'Government schemes',
  'General farming discussion',
] as const
export type CommunityCategory = (typeof COMMUNITY_CATEGORIES)[number]

export interface CommunityPost {
  id: string
  authorId: string
  authorName: string
  authorVillage: string
  category: CommunityCategory
  title: string
  body: string
  images: string[]
  likes: string[]
  commentCount: number
  answersAccepted?: string
  reportedBy: string[]
  hidden: boolean
  createdAt: number
  updatedAt: number
}

export interface CommunityComment {
  id: string
  postId: string
  authorId: string
  authorName: string
  body: string
  likes: string[]
  createdAt: number
}

/* ------------------------------- schemes -------------------------------- */
export interface GovernmentScheme {
  id: string
  name: string
  department: string
  level: 'Central' | 'State (Tamil Nadu)'
  summary: string
  benefits: string[]
  eligibility: string[]
  documents: string[]
  applicationSteps: string[]
  officialUrl: string
  lastVerified: string
  /** Structured rules used by the deterministic matcher. */
  criteria: {
    maxLandAcres?: number
    minLandAcres?: number
    maxAnnualIncome?: number
    states?: string[]
    requiresIrrigation?: boolean
    irrigationTypes?: IrrigationType[]
    crops?: string[]
    farmerCategories?: FarmerProfile['farmerCategory'][]
    requiresOrganic?: boolean
    requiresSmallMarginal?: boolean
  }
}

export interface SchemeRecommendation {
  schemeId: string
  schemeName: string
  matchScore: number
  matchedReasons: string[]
  unmetConditions: string[]
  estimatedBenefit: string
}

/* ------------------------------- vouchers ------------------------------- */
export interface Voucher {
  id: string
  code: string
  title: string
  partner: string
  category: 'Seeds' | 'Fertilizers' | 'Equipment' | 'Tools' | 'Irrigation' | 'Transportation' | 'Services'
  discountPct: number
  maxDiscountInr: number
  minPurchaseInr: number
  expiresAt: number
  instructions: string[]
  verifiedPartner: boolean
  createdAt: number
}

export interface VoucherRedemption {
  id: string
  voucherId: string
  voucherCode: string
  farmerId: string
  redeemedAt: number
  status: 'reserved' | 'used'
  savedInr: number
}

/* ------------------------------ awareness ------------------------------- */
export const AWARENESS_CATEGORIES = [
  'Modern farming methods',
  'Organic farming',
  'Soil health',
  'Water management',
  'Crop rotation',
  'Pest and disease management',
  'Agricultural technology',
  'Government announcements',
  'Market awareness',
  'Financial literacy',
  'Sustainable farming',
] as const
export type AwarenessCategory = (typeof AWARENESS_CATEGORIES)[number]

export interface AwarenessArticle {
  id: string
  title: string
  titleTa?: string
  category: AwarenessCategory
  summary: string
  body: string[]
  readMinutes: number
  language: 'en' | 'ta' | 'both'
  mediaType: 'article' | 'video' | 'guide'
  videoUrl?: string
  downloadable?: { label: string; format: string }[]
  publishedAt: number
  lastVerified: string
  author: string
  published: boolean
}

/* ---------------------------- notifications ----------------------------- */
export type NotificationType =
  | 'order'
  | 'payment'
  | 'pickup'
  | 'delivery'
  | 'price'
  | 'demand'
  | 'weather'
  | 'disaster'
  | 'emergency'
  | 'scheme'
  | 'voucher'
  | 'community'
  | 'system'

export interface AppNotification {
  id: string
  userId: string
  type: NotificationType
  title: string
  body: string
  link?: string
  read: boolean
  createdAt: number
}

/* --------------------------- traceability / QR -------------------------- */
export interface ProductBatch {
  id: string
  batchCode: string
  farmerId: string
  farmerPublicName: string
  productId: string
  productName: string
  variety: string
  harvestDate: string
  cultivationMethod: string
  quality: QualityGrade
  village: string
  district: string
  state: string
  quantity: number
  unit: Unit
  journey: { at: number; label: string; detail: string }[]
  deliveryStatus: 'at-farm' | 'picked-up' | 'in-transit' | 'delivered'
  createdAt: number
  updatedAt: number
}

/* -------------------------------- assistant ----------------------------- */
export interface ChatMessage {
  id: string
  /** Owner uid — required so security rules can scope reads per farmer. */
  userId: string
  conversationId: string
  role: 'user' | 'assistant'
  content: string
  createdAt: number
  /** False when answered by the offline knowledge base instead of Gemini. */
  fromModel: boolean
}

/* -------------------------- service result types ------------------------ */
export type DataMode = 'firebase' | 'demo'

export interface Result<T> {
  data: T | null
  error: string | null
}
