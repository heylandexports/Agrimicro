import { isFirebaseConfigured } from '../lib/firebase'
import type { FarmerProfile, LanguageCode } from '../types'

/**
 * AgriGrow AI assistant bridge.
 *
 * Real path: a Firebase Cloud Function (`aiAssistant`, region asia-south1) holds
 * the Gemini key in Secret Manager, builds the prompt, and returns the answer.
 * The browser never sees an API key, and the function rate-limits per user.
 * See functions/src/ai/assistant.ts.
 *
 * Fallback path (no Firebase project configured): a curated offline knowledge
 * base with keyword matching. It is NOT a language model, the UI labels it
 * "offline knowledge base", and it refuses to give chemical dosing advice.
 */

export interface AssistantReply {
  answer: string
  /** false → answered by the offline knowledge base, not Gemini. */
  fromModel: boolean
  highRisk: boolean
}

export interface AssistantTurn {
  role: 'user' | 'assistant'
  content: string
}

export const SUGGESTED_QUESTIONS = [
  'When should I stop irrigating my tomato before harvest?',
  'How do I read my soil health card?',
  'What does the PM-KISAN scheme pay and who is eligible?',
  'Whitefly in brinjal — what should I check first?',
  'Is it worth taking my tomatoes to Chennai this week?',
  'How do I add a product on AgriGrow?',
]

export const HIGH_RISK_PATTERNS = [
  /dos(e|age)/i,
  /how much (pesticide|insecticide|fungicide|herbicide|chemical)/i,
  /spray (which|what|how much)/i,
  /mix .*(pesticide|insecticide|chemical)/i,
  /(monocrotophos|endosulfan|paraquat|phorate|methyl parathion)/i,
]

const DISCLAIMER =
  'I give general farming guidance only. For pesticide choice, dose or any chemical treatment, confirm with your block agricultural officer or the Kisan Call Centre on 1800-180-1551 before you act.'

interface KnowledgeEntry {
  keywords: string[]
  title: string
  body: string
  source?: string
}

const KNOWLEDGE: KnowledgeEntry[] = [
  {
    keywords: ['tomato', 'irrigat', 'water', 'harvest', 'stop'],
    title: 'Irrigation around tomato harvest',
    body: 'Stop irrigation 7–10 days before the final harvest if the crop is going to a distant market: the fruit firms up, travels better and cracks less. Do not stop water earlier than that during flowering or fruit-set — water stress at that stage causes flower drop and blossom-end rot. In drip, keep a light run until the last picking if the fruit is for local sale.',
    source: 'General agronomy practice; confirm timing with your local KVK for your variety.',
  },
  {
    keywords: ['soil', 'health card', 'npk', 'ph', 'organic carbon', 'test'],
    title: 'Reading a soil health card',
    body: 'Focus on five numbers: nitrogen (N), phosphorus (P), potassium (K), pH and organic carbon. pH decides how much fertiliser the plant can actually take up — below 6.0 apply lime as recommended, above 8.5 use gypsum plus organic matter. Organic carbon below 0.5% means the soil structure is degrading; farmyard manure or a green manure crop does more for yield than extra urea. Always retest at the same spot every two years so the two cards are comparable.',
  },
  {
    keywords: ['pm-kisan', 'pmkisan', 'kisan samman', 'income support', '6000'],
    title: 'PM-KISAN',
    body: 'PM-KISAN pays ₹6,000 per year to eligible landholding farmer families in three ₹2,000 instalments, transferred directly to the bank account. You need Aadhaar, land records, a bank account in your name and a mobile number. Some categories are excluded — income-tax payers, institutional landholders and serving government employees, as defined in the scheme guidelines. Register or check your status at pmkisan.gov.in. AgriGrow shows schemes from a curated dataset; always confirm current terms on the official portal.',
  },
  {
    keywords: ['pmfby', 'fasal bima', 'crop insurance', 'insurance', 'claim'],
    title: 'Crop insurance (PMFBY)',
    body: 'Under PMFBY the farmer pays 2% of the sum insured for kharif food and oilseed crops, 1.5% for rabi and 5% for commercial or horticultural crops, with the balance subsidised. Enrol before the notified cut-off date for the season — after that no claim can be accepted. If a crop is damaged, report it within 72 hours through the portal, your bank or the insurance company so an assessor can visit before the field is cleared.',
  },
  {
    keywords: ['whitefly', 'pest', 'brinjal', 'sucking', 'yellow trap', 'neem'],
    title: 'Whitefly and sucking pests',
    body: 'Scout twice a week: turn 20 leaves over and count. Yellow sticky traps at 8–10 per acre tell you when adults are flying — spray on the trap count, not on a calendar. Neem-based products work on early stages and need to reach the underside of the leaf, so use an upward nozzle at low pressure early in the morning. Check for ants, which protect whitefly. Rotate any chemical group you use and never mix products you have not tested. For the choice of molecule and dose, ask your block agricultural officer or the plant protection centre.',
  },
  {
    keywords: ['borer', 'fruit borer', 'caterpillar', 'worm'],
    title: 'Fruit borer in tomato and brinjal',
    body: 'Pheromone traps at 5 per acre give you an early warning of adult moths. Remove and destroy infested fruits — a single neglected fruit can carry larvae into the next generation. Keep the field free of alternate hosts and avoid continuous tomato–brinjal cropping on the same plot. Chemical control needs a specific recommendation; ask your agricultural officer rather than guessing a dose.',
  },
  {
    keywords: ['fertilizer', 'urea', 'dose', 'npk', 'apply', 'top dress'],
    title: 'Fertiliser timing',
    body: 'Split nitrogen instead of applying it in one go: roughly one third basal, one third at tillering or vegetative stage, one third at flowering or panicle initiation. A single heavy dose of urea leaches away, especially in flooded paddy, and leaves the crop hungry later. Never top-dress onto dry soil when rain is not expected — apply just before irrigation or light rain. For the exact quantity, follow your soil health card recommendation, which is specific to your field, not a general number.',
  },
  {
    keywords: ['drip', 'sprinkler', 'micro irrigation', 'subsidy drip', 'pressure', 'filter'],
    title: 'Drip irrigation checks',
    body: 'Before buying, measure how much water your borewell or canal actually delivers in an hour and ask for emitter spacing and discharge in writing. A sand or screen filter is essential in delta canal water; a clogged lateral is the most common reason a new system is abandoned within two seasons. Flush laterals monthly and clean the filter weekly during canal rotation. The micro-irrigation subsidy is released only after post-installation inspection, so keep the quotation and installation certificate.',
  },
  {
    keywords: ['weather', 'rain', 'forecast', 'irrigate before rain'],
    title: 'Using the forecast',
    body: 'If rain of 20 mm or more is forecast within 48 hours, skip the next irrigation — vegetable crops in most delta soils hold enough moisture through that. Stop spraying if rain is expected within 6 hours; the chemical washes off and your money is gone. When a dry week with high temperatures is forecast, prioritise water for the youngest blocks and switch to alternate-day drip rather than a short run every day.',
  },
  {
    keywords: ['price', 'sell', 'market', 'fair price', 'koyambedu', 'mandi', 'rate'],
    title: 'Getting a fair price',
    body: 'Compare the net figure, not the headline rate: subtract transport per kg, commission, and the value of the day you spend at the market. Grading pays — a uniform Grade A crate typically fetches about 10% over the mixed lot, which often beats the price difference between two markets. For a larger consignment, grouping with two or three neighbouring farmers into one truck usually cuts transport cost per kg sharply. AgriGrow\'s fair-price page gives an indicative range, not a live mandi quote; confirm the actual rate at the yard.',
  },
  {
    keywords: ['scheme', 'subsidy', 'government', 'apply', 'document'],
    title: 'Government schemes',
    body: 'The Government Schemes page lists central and Tamil Nadu schemes with benefits, eligibility, documents and official links, and the AI Scheme Suggestions page scores them against your own profile. The score is an indicator only — the department makes the decision. The documents most often asked for are Aadhaar, patta/chitta/adangal land records, bank passbook and a quotation from an empanelled supplier, so keep one folder with copies.',
  },
  {
    keywords: ['agrigrow', 'add product', 'how do i', 'use the app', 'platform', 'order'],
    title: 'Using AgriGrow',
    body: 'To list produce: My Products → Add product, then fill in the crop, quantity, unit and expected price, and upload a photo. To check a price: AI Fair Price, choose the crop and quality. Orders arrive under Orders & Sales where you accept or reject with a reason. Transport is arranged under Smart Logistics — you can share a truck with neighbouring farmers on the same route. Every batch you create gets a QR code so a buyer can see where the produce came from.',
  },
  {
    keywords: ['traceability', 'qr', 'batch'],
    title: 'QR traceability',
    body: 'Open QR Traceability and create a batch from a listed product. AgriGrow generates a unique batch code and a QR image you can download or print. Attach the label to the crate: a buyer scanning it sees the crop, variety, harvest date, village and delivery status — but never your phone number or bank details.',
  },
  {
    keywords: ['organic', 'vermicompost', 'natural farming', 'pgs'],
    title: 'Organic conversion',
    body: 'Yield commonly dips for the first one or two seasons during conversion; plan for that before you commit a whole farm. Vermicompost at 2 tonnes per acre plus a bio-fertiliser such as azospirillum for paddy is the usual starting point. For certification, PKVY supports clusters of farmers through the Participatory Guarantee System. Keep input records from day one — certification is an evidence exercise, not a declaration.',
  },
  {
    keywords: ['emergency', 'flood', 'cyclone', 'damage', 'help', 'relief'],
    title: 'Emergency and crop damage',
    body: 'For an immediate threat to life, call 112. For disaster-related help call the NDMA helpline 1078. Report crop damage to your village revenue officer and the block agriculture office, with photographs taken before you clear the field — the compensation process needs evidence of the standing crop. In AgriGrow, Disaster Management lets you file a crop damage report, and Emergency Assistance logs a request with its own status trail. Be aware: an AgriGrow request is recorded on this platform and reviewed by its administrators; it is not automatically delivered to a government department.',
  },
  {
    keywords: ['water', 'drought', 'borewell', 'mulch'],
    title: 'Managing a dry spell',
    body: 'Mulch around the base of vegetable plants to cut evaporation — even straw gives you several extra days of moisture. Switch from a short daily run to an alternate-day deeper drip run. Delay top-dressing until soil moisture returns. Prioritise the youngest and highest-value blocks. Before the borewell yield falls further, measure it and plan the next two weeks around the measured number, not a guess.',
  },
]

/**
 * Answers without a language model: keyword-weighted retrieval over a curated
 * base. Deterministic, offline and honest about what it is.
 */
export function offlineAnswer(question: string, profile: FarmerProfile | null): AssistantReply {
  const normalised = question.toLowerCase()
  const highRisk = HIGH_RISK_PATTERNS.some((pattern) => pattern.test(question))

  const scored = KNOWLEDGE.map((entry) => {
    const score = entry.keywords.reduce(
      (total, keyword) => (normalised.includes(keyword.toLowerCase()) ? total + keyword.length : total),
      0,
    )
    return { entry, score }
  }).sort((a, b) => b.score - a.score)

  const best = scored[0]
  const context = profile?.farmLocation?.district
    ? ` For your farm in ${profile.farmLocation.district}${profile.mainCrops?.length ? ` growing ${profile.mainCrops.slice(0, 3).join(', ')}` : ''},`
    : ''

  if (best && best.score > 0) {
    return {
      answer: `${best.entry.body}${context ? `\n\nNote:${context} verify any crop-protection decision locally.` : ''}${
        highRisk ? `\n\nImportant: ${DISCLAIMER}` : ''
      }`,
      fromModel: false,
      highRisk,
    }
  }

  return {
    answer: `I do not have a confident answer to that in the offline knowledge base that is running right now. I can help with crop cultivation, soil health, irrigation, pest scouting, market prices, weather, government schemes and how to use AgriGrow. Try one of the suggested questions, or call the Kisan Call Centre on 1800-180-1551 for free agricultural advice.${
      highRisk ? `\n\nImportant: ${DISCLAIMER}` : ''
    }`,
    fromModel: false,
    highRisk,
  }
}

/**
 * Sends the question to the `aiAssistant` Cloud Function when Firebase is
 * configured; otherwise falls back to the offline base and says so.
 */
export async function askAssistant(args: {
  question: string
  language: LanguageCode
  history: AssistantTurn[]
  profile: FarmerProfile | null
}): Promise<AssistantReply> {
  const fallback = offlineAnswer(args.question, args.profile)
  if (!isFirebaseConfigured) return fallback

  try {
    const { app } = await import('../lib/firebase')
    if (!app) return fallback
    const { getFunctions, httpsCallable } = await import('firebase/functions')
    const functions = getFunctions(app, 'asia-south1')
    const callable = httpsCallable<
      { question: string; language: string; history: AssistantTurn[]; context: string },
      { answer: string }
    >(functions, 'aiAssistant')

    const response = await callable({
      question: args.question,
      language: args.language,
      history: args.history.slice(-8),
      context: args.profile
        ? JSON.stringify({
            district: args.profile.farmLocation?.district,
            state: args.profile.farmLocation?.state,
            crops: args.profile.mainCrops,
            irrigation: args.profile.irrigationType,
            farmingMethod: args.profile.farmingMethod,
            farmSizeAcres: args.profile.farmSizeAcres,
          })
        : '{}',
    })

    const answer = String(response.data?.answer ?? '').trim()
    if (!answer) return fallback
    return { answer, fromModel: true, highRisk: fallback.highRisk }
  } catch (error) {
    console.warn('[AgriGrow] AI function unavailable, using offline knowledge base:', error)
    return {
      ...fallback,
      answer: `${fallback.answer}\n\n(The AgriGrow AI service could not be reached just now, so this answer came from the offline knowledge base.)`,
    }
  }
}
