import type { FarmerProfile, GovernmentScheme, SchemeRecommendation } from '../types'

/**
 * Deterministic scheme eligibility matcher.
 *
 * Structured rules decide WHO may be eligible; natural language is only used to
 * explain why. That order matters: an LLM must never invent eligibility or an
 * application link. Every result still carries the scheme's own official URL and
 * lastVerified date, and the UI states that this is an indicator, not an
 * official sanction.
 */

export interface SchemeMatchInput {
  state: string
  landAcres: number | null
  crops: string[]
  annualIncomeInr: number | null
  irrigationType: string
  farmingMethod: string
  farmerCategory: string
}

export function matchInputFromProfile(profile: FarmerProfile | null): SchemeMatchInput {
  return {
    state: profile?.farmLocation?.state ?? '',
    landAcres: profile?.farmSizeAcres ?? null,
    crops: profile?.mainCrops ?? [],
    annualIncomeInr: profile?.annualIncomeInr ?? null,
    irrigationType: profile?.irrigationType ?? '',
    farmingMethod: profile?.farmingMethod ?? '',
    farmerCategory: profile?.farmerCategory ?? '',
  }
}

const hasIrrigation = (type: string): boolean =>
  Boolean(type) && type !== 'Rain-fed'

export function matchSchemes(
  schemes: GovernmentScheme[],
  input: SchemeMatchInput,
): SchemeRecommendation[] {
  const results: SchemeRecommendation[] = []

  for (const scheme of schemes) {
    const criteria = scheme.criteria ?? {}
    const matched: string[] = []
    const unmet: string[] = []
    let checks = 0
    let passed = 0

    const check = (condition: boolean | null, passText: string, failText: string) => {
      if (condition === null) return
      checks += 1
      if (condition) {
        passed += 1
        matched.push(passText)
      } else {
        unmet.push(failText)
      }
    }

    if (criteria.states && criteria.states.length) {
      check(
        Boolean(input.state) && criteria.states.includes(input.state),
        `Available in ${input.state}`,
        `This is a ${criteria.states.join(' / ')} scheme — your farm is registered in ${input.state || 'an unlisted state'}.`,
      )
    } else {
      check(true, `National scheme — applies in ${input.state || 'all states'}`, '')
    }

    if (criteria.maxLandAcres !== undefined) {
      check(
        input.landAcres !== null && input.landAcres <= criteria.maxLandAcres,
        `Holding of ${input.landAcres ?? '—'} acres is within the ${criteria.maxLandAcres}-acre limit`,
        `Your holding of ${input.landAcres ?? '—'} acres is above the ${criteria.maxLandAcres}-acre limit for this scheme.`,
      )
    }

    if (criteria.minLandAcres !== undefined) {
      check(
        input.landAcres !== null && input.landAcres >= criteria.minLandAcres,
        `Holding meets the ${criteria.minLandAcres}-acre minimum`,
        `A minimum holding of ${criteria.minLandAcres} acres is required.`,
      )
    }

    if (criteria.maxAnnualIncome !== undefined) {
      check(
        input.annualIncomeInr === null || input.annualIncomeInr <= criteria.maxAnnualIncome,
        'Annual income is within the scheme limit',
        `Annual income exceeds the scheme limit of ₹${criteria.maxAnnualIncome.toLocaleString('en-IN')}.`,
      )
    }

    if (criteria.requiresIrrigation) {
      check(
        hasIrrigation(input.irrigationType),
        `Irrigation already in place (${input.irrigationType})`,
        'An assured irrigation source is usually required; your profile shows rain-fed cultivation.',
      )
    }

    if (criteria.irrigationTypes && criteria.irrigationTypes.length) {
      check(
        criteria.irrigationTypes.includes(input.irrigationType as never),
        `Your irrigation type (${input.irrigationType}) is covered`,
        `Irrigation types covered: ${criteria.irrigationTypes.join(', ')}.`,
      )
    }

    if (criteria.crops && criteria.crops.length) {
      const overlap = input.crops.filter((crop) =>
        criteria.crops!.some(
          (item) => item.toLowerCase() === crop.toLowerCase() || crop.toLowerCase().includes(item.toLowerCase()),
        ),
      )
      check(
        overlap.length > 0 || input.crops.length === 0,
        overlap.length ? `You grow ${overlap.slice(0, 3).join(', ')}` : 'Crop list not yet entered',
        `This scheme covers ${criteria.crops.join(', ')} — none of your registered crops match.`,
      )
    }

    if (criteria.requiresOrganic) {
      check(
        ['Organic', 'Natural farming'].includes(input.farmingMethod),
        `Your farming method (${input.farmingMethod}) fits an organic programme`,
        'This programme targets organic or natural farming; your profile shows conventional/mixed cultivation.',
      )
    }

    if (criteria.requiresSmallMarginal) {
      check(
        input.farmerCategory === 'Small / marginal',
        'You are recorded as a small / marginal farmer',
        'Reserved for small and marginal farmers.',
      )
    }

    const score = checks === 0 ? 50 : Math.round((passed / checks) * 100)
    const estimatedBenefit = estimateBenefit(scheme, input)

    results.push({
      schemeId: scheme.id,
      schemeName: scheme.name,
      matchScore: score,
      matchedReasons: matched,
      unmetConditions: unmet,
      estimatedBenefit,
    })
  }

  return results.sort((a, b) => b.matchScore - a.matchScore)
}

function estimateBenefit(scheme: GovernmentScheme, input: SchemeMatchInput): string {
  switch (scheme.id) {
    case 'sch_pmkisan':
      return 'Up to ₹6,000 per year in three instalments (indicative, subject to eligibility)'
    case 'sch_pmkmy':
      return '₹3,000 per month pension from age 60 (indicative, contribution applies)'
    case 'sch_pmfby': {
      const acres = input.landAcres ?? 0
      return acres
        ? `Farmer premium capped at 2% (kharif) / 1.5% (rabi) of the sum insured — for ${acres} acres the premium depends on the notified sum insured`
        : 'Premium support of 2% (kharif) / 1.5% (rabi) with the balance subsidised'
    }
    case 'sch_pmksy':
    case 'sch_tn_micro_irrigation':
      return 'Subsidy on micro-irrigation unit cost; the exact percentage depends on your farmer category and the current state norm'
    case 'sch_smam':
    case 'sch_tn_farm_machinery':
      return 'Subsidy on machine price, higher for small / marginal farmers — amount depends on the approved model and district allocation'
    case 'sch_aif':
      return '3% interest subvention on eligible loans (subject to the project being sanctioned)'
    default:
      return scheme.benefits[0] ?? 'See the scheme benefits list'
  }
}
