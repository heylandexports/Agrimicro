import { onCall } from 'firebase-functions/v2/https'
import { defineSecret } from 'firebase-functions/params'
import { getFirestore } from 'firebase-admin/firestore'
import { GoogleGenerativeAI } from '@google/generative-ai'
import { requireUid } from '../lib/guards.js'

/**
 * recommendGovernmentSchemes
 *
 * Structured eligibility rules decide the match. The language model is used ONLY
 * to write a short explanation of a match that the rules already made — it never
 * sees a scheme it may propose, never creates a link and never adds a condition.
 *
 * If no Gemini key is configured the function still returns matches with an
 * explanation generated from the rule output, so the feature degrades honestly
 * rather than breaking.
 */

const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY')

interface SchemeCriteria {
  maxLandAcres?: number
  minLandAcres?: number
  maxAnnualIncome?: number
  states?: string[]
  requiresIrrigation?: boolean
  crops?: string[]
  requiresOrganic?: boolean
  requiresSmallMarginal?: boolean
}

interface SchemeDoc {
  id: string
  name: string
  department: string
  level: string
  summary: string
  benefits: string[]
  eligibility: string[]
  documents: string[]
  applicationSteps: string[]
  officialUrl: string
  lastVerified: string
  criteria?: SchemeCriteria
}

interface FarmerProfileDoc {
  farmLocation?: { state?: string; district?: string }
  farmSizeAcres?: number | null
  mainCrops?: string[]
  annualIncomeInr?: number | null
  irrigationType?: string
  farmingMethod?: string
  farmerCategory?: string
}

function evaluate(scheme: SchemeDoc, profile: FarmerProfileDoc) {
  const criteria = scheme.criteria ?? {}
  const matched: string[] = []
  const unmet: string[] = []
  let checks = 0
  let passed = 0

  const check = (condition: boolean, passText: string, failText: string) => {
    checks += 1
    if (condition) {
      passed += 1
      matched.push(passText)
    } else {
      unmet.push(failText)
    }
  }

  const state = profile.farmLocation?.state ?? ''
  const land = profile.farmSizeAcres ?? null
  const income = profile.annualIncomeInr ?? null
  const crops = profile.mainCrops ?? []

  if (criteria.states?.length) {
    check(criteria.states.includes(state), `Available in ${state}`, `Only for ${criteria.states.join(' / ')}.`)
  } else {
    check(true, `National scheme — applies in ${state || 'all states'}`, '')
  }
  if (criteria.maxLandAcres !== undefined) {
    check(
      land !== null && land <= criteria.maxLandAcres,
      `Holding within the ${criteria.maxLandAcres}-acre limit`,
      `Holding above the ${criteria.maxLandAcres}-acre limit.`,
    )
  }
  if (criteria.minLandAcres !== undefined) {
    check(
      land !== null && land >= criteria.minLandAcres,
      `Holding meets the ${criteria.minLandAcres}-acre minimum`,
      `A minimum holding of ${criteria.minLandAcres} acres is required.`,
    )
  }
  if (criteria.maxAnnualIncome !== undefined) {
    check(
      income === null || income <= criteria.maxAnnualIncome,
      'Annual income is within the scheme limit',
      'Annual income exceeds the scheme limit.',
    )
  }
  if (criteria.requiresIrrigation) {
    check(
      Boolean(profile.irrigationType) && profile.irrigationType !== 'Rain-fed',
      `Irrigation already in place (${profile.irrigationType})`,
      'An assured irrigation source is usually required.',
    )
  }
  if (criteria.crops?.length) {
    const overlap = crops.filter((crop) =>
      criteria.crops?.some((item) => item.toLowerCase() === crop.toLowerCase()),
    )
    check(
      overlap.length > 0 || crops.length === 0,
      overlap.length ? `You grow ${overlap.slice(0, 3).join(', ')}` : 'Crop list not yet entered',
      `Covers ${criteria.crops.join(', ')} — none of your registered crops match.`,
    )
  }
  if (criteria.requiresOrganic) {
    check(
      ['Organic', 'Natural farming'].includes(profile.farmingMethod ?? ''),
      `Farming method (${profile.farmingMethod}) fits an organic programme`,
      'Targets organic or natural farming.',
    )
  }
  if (criteria.requiresSmallMarginal) {
    check(
      profile.farmerCategory === 'Small / marginal',
      'Recorded as a small / marginal farmer',
      'Reserved for small and marginal farmers.',
    )
  }

  const score = checks === 0 ? 50 : Math.round((passed / checks) * 100)
  return { matched, unmet, score }
}

export const recommendGovernmentSchemes = onCall(
  { region: 'asia-south1', enforceAppCheck: true, secrets: [GEMINI_API_KEY], cors: true, timeoutSeconds: 60 },
  async (request) => {
    const uid = requireUid(request)
    const db = getFirestore()

    const [profileSnapshot, schemesSnapshot] = await Promise.all([
      db.collection('farmerProfiles').doc(uid).get(),
      db.collection('governmentSchemes').limit(200).get(),
    ])

    const profile = (profileSnapshot.data() ?? {}) as FarmerProfileDoc
    const schemes = schemesSnapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }) as SchemeDoc)

    const evaluated = schemes
      .map((scheme) => {
        const result = evaluate(scheme, profile)
        return { scheme, ...result }
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, 8)

    // Optional model-written explanation of matches the rules already produced.
    let explanations: Record<string, string> = {}
    try {
      const apiKey = GEMINI_API_KEY.value()
      const client = new GoogleGenerativeAI(apiKey)
      const model = client.getGenerativeModel({
        model: process.env.GEMINI_MODEL || 'gemini-1.5-flash',
        systemInstruction:
          'You rewrite eligibility notes into one short paragraph of simple English for an Indian farmer. ' +
          'You may ONLY use the facts given. Never add a benefit, an amount, a deadline, a document or a link. ' +
          'Never say the farmer is eligible or approved — say "may apply" and mention what still needs confirming.',
      })
      const prompt = evaluated
        .map(
          (row, index) =>
            `${index + 1}. Scheme: ${row.scheme.name}\n   Matched: ${row.matched.join('; ') || 'none'}\n   Unmet: ${
              row.unmet.join('; ') || 'none'
            }`,
        )
        .join('\n')
      const response = await model.generateContent(
        `Write one paragraph per scheme, prefixed with its number.\n\n${prompt}`,
      )
      const text = response.response.text() ?? ''
      const blocks = text.split(/\n(?=\d+\.)/)
      for (const block of blocks) {
        const match = block.match(/^(\d+)\./)
        if (!match) continue
        const index = Number(match[1]) - 1
        const row = evaluated[index]
        if (row) explanations[row.scheme.id] = block.replace(/^\d+\.\s*/, '').trim()
      }
    } catch (error) {
      console.info('[recommendGovernmentSchemes] Model explanation unavailable, using rule text:', error)
      explanations = {}
    }

    const results = evaluated.map((row) => ({
      schemeId: row.scheme.id,
      schemeName: row.scheme.name,
      department: row.scheme.department,
      level: row.scheme.level,
      matchScore: row.score,
      matchedReasons: row.matched,
      unmetConditions: row.unmet,
      benefits: row.scheme.benefits,
      documents: row.scheme.documents,
      applicationSteps: row.scheme.applicationSteps,
      officialUrl: row.scheme.officialUrl,
      lastVerified: row.scheme.lastVerified,
      explanation:
        explanations[row.scheme.id] ??
        `This may apply because ${row.matched.join('; ') || 'no condition could be tested'}. ${
          row.unmet.length ? `Still to confirm: ${row.unmet[0]}` : 'No blocking condition was found in your profile.'
        }`,
    }))

    return {
      generatedAt: Date.now(),
      source: 'governmentSchemes collection + deterministic eligibility rules',
      results,
      disclaimer:
        'Indicative only. Eligibility is decided by the administering department, and benefit amounts depend on the district allocation. Confirm on the official portal before applying.',
    }
  },
)
