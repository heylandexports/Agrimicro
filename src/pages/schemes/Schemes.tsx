import { useMemo, useState } from 'react'
import { CheckCircle2, ExternalLink, Landmark, Save, Sparkles } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import {
  Badge,
  Button,
  EmptyState,
  ErrorBlock,
  InfoNote,
  LoadingBlock,
  PageHeader,
  SectionCard,
  Select,
  TextInput,
} from '../../components/ui'
import { FormGrid, StatCard } from '../../components/common'
import { useAsync } from '../../hooks/useAsync'
import { createDoc } from '../../services/db'
import { loadReferenceCollection } from '../../services/reference'
import { matchSchemes, type SchemeMatchInput } from '../../services/schemes'
import { ALL_CROPS, DISTRICTS, FARMER_CATEGORIES, FARMING_METHODS, IRRIGATION_TYPES, STATES } from '../../data/geo'
import { formatDate, formatMoney } from '../../lib/format'
import type { GovernmentScheme, SchemeRecommendation } from '../../types'

export function Schemes() {
  const { uid, profile, toast } = useApp()

  const reference = useAsync(async () => loadReferenceCollection<GovernmentScheme>('governmentSchemes'), [])

  const [state, setState] = useState(profile?.farmLocation?.state ?? 'Tamil Nadu')
  const [district, setDistrict] = useState(profile?.farmLocation?.district ?? '')
  const [landAcres, setLandAcres] = useState(profile?.farmSizeAcres != null ? String(profile.farmSizeAcres) : '')
  const [crop, setCrop] = useState(profile?.mainCrops?.[0] ?? '')
  const [farmerCategory, setFarmerCategory] = useState<string>(profile?.farmerCategory ?? '')
  const [income, setIncome] = useState(profile?.annualIncomeInr != null ? String(profile.annualIncomeInr) : '')
  const [irrigation, setIrrigation] = useState<string>(profile?.irrigationType ?? '')
  const [method, setMethod] = useState<string>(profile?.farmingMethod ?? '')
  const [eligibleOnly, setEligibleOnly] = useState(true)
  const [saving, setSaving] = useState(false)

  const schemes = reference.data?.rows ?? []
  const districts = DISTRICTS[state] ?? []

  const input: SchemeMatchInput = {
    state,
    landAcres: landAcres === '' ? null : Number(landAcres),
    crops: crop ? [crop] : [],
    annualIncomeInr: income === '' ? null : Number(income),
    irrigationType: irrigation,
    farmingMethod: method,
    farmerCategory,
  }

  const matches = useMemo(() => matchSchemes(schemes, input), [schemes, input])

  const shown = eligibleOnly ? matches.filter((match) => match.matchScore >= 60) : matches
  const best = matches[0]

  const save = async () => {
    if (!uid) return
    setSaving(true)
    try {
      for (const match of matches.slice(0, 10)) {
        await createDoc<SchemeRecommendation & { id: string; farmerId: string; createdAt: number }>(
          'schemeRecommendations',
          {
            ...match,
            id: `rec_${Date.now()}_${match.schemeId}`,
            farmerId: uid,
            createdAt: Date.now(),
          },
        )
      }
      toast('Scheme matches saved to your account.')
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not save the matches.', 'error')
    } finally {
      setSaving(false)
    }
  }

  const schemeById = (id: string) => schemes.find((scheme) => scheme.id === id)

  return (
    <>
      <PageHeader
        title="Government Schemes"
        subtitle="Schemes that may apply to you, and why. The department decides eligibility."
        badge={
          reference.data ? (
            <Badge tone={reference.data.source === 'firestore' ? 'green' : 'amber'}>
              {reference.data.source === 'firestore'
                ? 'Live scheme records'
                : reference.data.source === 'demo'
                  ? 'Demo store records'
                  : 'Bundled reference set'}
            </Badge>
          ) : undefined
        }
        actions={
          <Button variant="outline" icon={<Save size={16} aria-hidden />} onClick={save} loading={saving} disabled={!matches.length}>
            Save matches
          </Button>
        }
      />

      <SectionCard title="Your details" description="From your farm profile — adjust to test." icon={<Landmark size={18} aria-hidden />}>
        <FormGrid columns={3}>
          <Select
            label="State"
            value={state}
            onChange={(event) => {
              setState(event.target.value)
              setDistrict('')
            }}
            options={STATES}
          />
          <Select
            label="District"
            value={district}
            onChange={(event) => setDistrict(event.target.value)}
            options={districts}
            placeholder="Select district"
          />
          <TextInput
            label="Landholding (acres)"
            type="number"
            min={0}
            step="0.1"
            value={landAcres}
            onChange={(event) => setLandAcres(event.target.value)}
          />
          <TextInput
            label="Main crop"
            value={crop}
            onChange={(event) => setCrop(event.target.value)}
            list="scheme-crops"
          />
          <datalist id="scheme-crops">
            {ALL_CROPS.map((item) => (
              <option key={item} value={item} />
            ))}
          </datalist>
          <Select
            label="Farmer category"
            value={farmerCategory}
            onChange={(event) => setFarmerCategory(event.target.value)}
            options={FARMER_CATEGORIES}
            placeholder="Select category"
          />
          <Select
            label="Irrigation"
            value={irrigation}
            onChange={(event) => setIrrigation(event.target.value)}
            options={IRRIGATION_TYPES}
            placeholder="Select irrigation"
          />
          <Select
            label="Farming method"
            value={method}
            onChange={(event) => setMethod(event.target.value)}
            options={FARMING_METHODS}
            placeholder="Select method"
          />
          <TextInput
            label="Annual income (₹)"
            type="number"
            min={0}
            value={income}
            onChange={(event) => setIncome(event.target.value)}
            hint="Only used for income-capped schemes."
          />
        </FormGrid>

        <div style={{ display: 'flex', gap: 8, marginTop: '0.8rem', flexWrap: 'wrap', alignItems: 'center' }}>
          <label style={{ display: 'inline-flex', gap: 6, alignItems: 'center', fontSize: '0.86rem', fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={eligibleOnly}
              onChange={(event) => setEligibleOnly(event.target.checked)}
              style={{ width: 20, height: 20, accentColor: '#1b7237' }}
            />
            Show only likely-eligible schemes
          </label>
        </div>
      </SectionCard>

      <div className="gg-grid-stats" style={{ margin: '1rem 0' }}>
        <StatCard label="Schemes assessed" value={matches.length} icon={<Landmark size={18} />} />
        <StatCard label="Likely eligible" value={matches.filter((match) => match.matchScore >= 60).length} tone="green" icon={<CheckCircle2 size={18} />} />
        <StatCard label="Best match" value={best ? best.schemeName : '—'} tone="blue" hint={best ? `${best.matchScore}% rule match` : ''} />
      </div>

      {reference.loading ? (
        <LoadingBlock label="Loading scheme records…" />
      ) : reference.error ? (
        <ErrorBlock message={reference.error} onRetry={reference.reload} />
      ) : shown.length === 0 ? (
        <EmptyState
          title="No scheme matches this profile yet"
          body="Adjust the details, or untick “show likely eligible only”."
        />
      ) : (
        <div style={{ display: 'grid', gap: '0.85rem' }}>
          {shown.map((match) => {
            const scheme = schemeById(match.schemeId)
            if (!scheme) return null
            return (
              <article key={match.schemeId} className="card" style={{ padding: '0.9rem' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'flex-start' }}>
                  <div style={{ flex: '1 1 260px' }}>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                      <h3 style={{ margin: 0, fontSize: '1.02rem' }}>{scheme.name}</h3>
                      <Badge tone={match.matchScore >= 75 ? 'green' : match.matchScore >= 60 ? 'blue' : 'amber'}>
                        {match.matchScore}% rule match
                      </Badge>
                      <Badge tone="grey">{scheme.level}</Badge>
                    </div>
                    <p style={{ margin: '0.25rem 0 0', fontSize: '0.82rem', color: 'var(--color-muted)' }}>
                      {scheme.department}
                    </p>
                    <p style={{ margin: '0.35rem 0 0', fontSize: '0.88rem' }}>{scheme.summary}</p>
                  </div>
                  <div style={{ textAlign: 'right', minWidth: 150 }}>
                    <p style={{ margin: 0, fontSize: '0.72rem', fontWeight: 700, color: 'var(--color-muted)' }}>Potential benefit</p>
                    <p style={{ margin: '0.1rem 0 0', fontSize: '0.86rem', fontWeight: 700, color: '#16612f' }}>
                      {match.estimatedBenefit}
                    </p>
                  </div>
                </div>

                <div className="gg-grid-tiles" style={{ marginTop: '0.75rem' }}>
                  <div>
                    <p style={{ margin: 0, fontSize: '0.78rem', fontWeight: 800, color: '#16612f' }}>Why it may apply</p>
                    <ul style={{ margin: '0.2rem 0 0', paddingLeft: '1.05rem', fontSize: '0.83rem' }}>
                      {match.matchedReasons.map((reason) => (
                        <li key={reason}>{reason}</li>
                      ))}
                    </ul>
                  </div>
                  {match.unmetConditions.length ? (
                    <div>
                      <p style={{ margin: 0, fontSize: '0.78rem', fontWeight: 800, color: '#9a201c' }}>Conditions to check</p>
                      <ul style={{ margin: '0.2rem 0 0', paddingLeft: '1.05rem', fontSize: '0.83rem' }}>
                        {match.unmetConditions.map((condition) => (
                          <li key={condition}>{condition}</li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                  <div>
                    <p style={{ margin: 0, fontSize: '0.78rem', fontWeight: 800 }}>Documents usually required</p>
                    <ul style={{ margin: '0.2rem 0 0', paddingLeft: '1.05rem', fontSize: '0.83rem' }}>
                      {scheme.documents.map((document) => (
                        <li key={document}>{document}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <details style={{ marginTop: '0.6rem' }}>
                  <summary style={{ cursor: 'pointer', fontSize: '0.84rem', fontWeight: 700, color: 'var(--color-primary-ink)' }}>
                    Benefits, eligibility and how to apply
                  </summary>
                  <div className="gg-grid-tiles" style={{ gap: '0.6rem', marginTop: '0.5rem' }}>
                    <div>
                      <p style={{ margin: 0, fontSize: '0.78rem', fontWeight: 800 }}>Benefits</p>
                      <ul style={{ margin: '0.2rem 0 0', paddingLeft: '1.05rem', fontSize: '0.83rem' }}>
                        {scheme.benefits.map((benefit) => (
                          <li key={benefit}>{benefit}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p style={{ margin: 0, fontSize: '0.78rem', fontWeight: 800 }}>Eligibility</p>
                      <ul style={{ margin: '0.2rem 0 0', paddingLeft: '1.05rem', fontSize: '0.83rem' }}>
                        {scheme.eligibility.map((rule) => (
                          <li key={rule}>{rule}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p style={{ margin: 0, fontSize: '0.78rem', fontWeight: 800 }}>How to apply</p>
                      <ol style={{ margin: '0.2rem 0 0', paddingLeft: '1.05rem', fontSize: '0.83rem' }}>
                        {scheme.applicationSteps.map((step) => (
                          <li key={step}>{step}</li>
                        ))}
                      </ol>
                    </div>
                  </div>
                </details>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginTop: '0.65rem' }}>
                  <a className="btn btn-outline btn-sm" href={scheme.officialUrl} target="_blank" rel="noreferrer noopener">
                    <ExternalLink size={15} aria-hidden />
                    Official scheme page
                  </a>
                  <span style={{ fontSize: '0.74rem', color: 'var(--color-muted)' }}>
                    Last verified {formatDate(scheme.lastVerified)}
                  </span>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <div style={{ marginTop: '1rem' }}>
        <InfoNote tone="warn" title="Indicative calculation">
          From the rules stored with each scheme. Not a guarantee of eligibility or approval; amounts depend on district
          allocation. Confirm on the official portal.
          {input.annualIncomeInr !== null ? ` Income used: ${formatMoney(input.annualIncomeInr)}.` : ''}
        </InfoNote>
      </div>

      <p style={{ marginTop: '0.8rem', fontSize: '0.85rem' }}>
        <Sparkles size={14} aria-hidden /> Want a personalised explanation of the top matches?{' '}
        <a href="/app/scheme-ai" style={{ fontWeight: 700 }}>Open AI Scheme Suggestions</a>
      </p>
    </>
  )
}
