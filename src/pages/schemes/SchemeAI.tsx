import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ExternalLink, Sparkles } from 'lucide-react'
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
} from '../../components/ui'
import { Callout, FormGrid, KeyValue, StatCard } from '../../components/common'
import { useAsync } from '../../hooks/useAsync'
import { loadReferenceCollection } from '../../services/reference'
import { matchInputFromProfile, matchSchemes } from '../../services/schemes'
import { formatDate, formatMoney } from '../../lib/format'
import type { GovernmentScheme } from '../../types'

/** Turns a rule match into the plain-language "why this may apply" paragraph. */
function explain(match: { matchedReasons: string[]; unmetConditions: string[]; schemeName: string }): string {
  if (match.matchedReasons.length === 0) {
    return `${match.schemeName} could not be matched to your profile yet — fill in your farm details so the rules have something to test.`
  }
  const positives = match.matchedReasons.slice(0, 4).join('; ')
  const negatives = match.unmetConditions.length
    ? ` Still to confirm: ${match.unmetConditions[0]}`
    : ' No blocking condition was found in your profile.'
  return `This is suggested because ${positives.charAt(0).toLowerCase()}${positives.slice(1)}.${negatives}`
}

export function SchemeAI() {
  const { profile, user } = useApp()
  const reference = useAsync(async () => loadReferenceCollection<GovernmentScheme>('governmentSchemes'), [])
  const [level, setLevel] = useState<'all' | 'Central' | 'State (Tamil Nadu)'>('all')

  const schemes = reference.data?.rows ?? []
  const input = matchInputFromProfile(profile)
  const matches = useMemo(() => matchSchemes(schemes, input), [schemes, input])

  const shown = matches
    .filter((match) => match.matchScore >= 50)
    .filter((match) => {
      if (level === 'all') return true
      const scheme = schemes.find((item) => item.id === match.schemeId)
      return scheme?.level === level
    })
    .slice(0, 8)

  const missingInputs = [
    input.landAcres === null ? 'landholding size' : null,
    input.crops.length === 0 ? 'main crops' : null,
    !input.farmerCategory ? 'farmer category' : null,
    !input.irrigationType ? 'irrigation type' : null,
  ].filter(Boolean) as string[]

  return (
    <>
      <PageHeader
        title="AI Scheme Suggestions"
        subtitle="Your farm profile compared with stored scheme rules."
        badge={<Badge tone="blue">Personalised</Badge>}
      />

      <div className="gg-grid-stats" style={{ marginBottom: '1rem' }}>
        <StatCard label="Profile used" value={profile?.fullName || user?.fullName || '—'} hint={profile?.farmerId} />
        <StatCard label="Landholding" value={input.landAcres != null ? `${input.landAcres} acres` : 'Not set'} tone="blue" />
        <StatCard label="Crops on file" value={input.crops.length ? input.crops.slice(0, 3).join(', ') : 'None yet'} tone="green" />
        <StatCard label="Strong matches" value={matches.filter((match) => match.matchScore >= 75).length} tone="green" />
      </div>

      {missingInputs.length ? (
        <div style={{ marginBottom: '1rem' }}>
          <InfoNote tone="warn" title="Your profile is missing some inputs">
            The matcher is using what it has, but adding <strong>{missingInputs.join(', ')}</strong> will make these
            suggestions sharper.{' '}
            <Link to="/app/farm" style={{ fontWeight: 700 }}>
              Complete my farm profile
            </Link>
          </InfoNote>
        </div>
      ) : null}

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: '0.9rem' }}>
        {(['all', 'Central', 'State (Tamil Nadu)'] as const).map((option) => (
          <Button
            key={option}
            size="sm"
            variant={level === option ? 'primary' : 'outline'}
            onClick={() => setLevel(option)}
          >
            {option === 'all' ? 'All schemes' : option}
          </Button>
        ))}
      </div>

      {reference.loading ? (
        <LoadingBlock label="Comparing your profile with scheme rules…" />
      ) : reference.error ? (
        <ErrorBlock message={reference.error} onRetry={reference.reload} />
      ) : shown.length === 0 ? (
        <EmptyState
          title="No strong match yet"
          body="Add landholding, crops, category and irrigation in My Farm first."
          icon={<Sparkles size={20} />}
          action={
            <Link className="btn btn-primary btn-sm" to="/app/farm">
              Complete farm profile
            </Link>
          }
        />
      ) : (
        <div style={{ display: 'grid', gap: '0.85rem' }}>
          {shown.map((match) => {
            const scheme = schemes.find((item) => item.id === match.schemeId)
            if (!scheme) return null
            return (
              <article key={match.schemeId} className="card" style={{ padding: '0.9rem' }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                  <h3 style={{ margin: 0, fontSize: '1.02rem' }}>{scheme.name}</h3>
                  <Badge tone={match.matchScore >= 75 ? 'green' : 'blue'}>{match.matchScore}% rule match</Badge>
                  <Badge tone="grey">{scheme.level}</Badge>
                </div>

                <div style={{ marginTop: '0.55rem' }}>
                  <Callout title="Why this may apply to you" tone="info" icon={<Sparkles size={16} aria-hidden />}>
                    {explain(match)}
                  </Callout>
                </div>

                <FormGrid columns={2}>
                  <div>
                    <p style={{ margin: '0.6rem 0 0.2rem', fontWeight: 800, fontSize: '0.84rem' }}>Potential benefits</p>
                    <ul style={{ margin: 0, paddingLeft: '1.05rem', fontSize: '0.84rem' }}>
                      <li>{match.estimatedBenefit}</li>
                      {scheme.benefits.slice(0, 2).map((benefit) => (
                        <li key={benefit}>{benefit}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p style={{ margin: '0.6rem 0 0.2rem', fontWeight: 800, fontSize: '0.84rem' }}>Documents and how to apply</p>
                    <ul style={{ margin: 0, paddingLeft: '1.05rem', fontSize: '0.84rem' }}>
                      {scheme.documents.slice(0, 3).map((document) => (
                        <li key={document}>{document}</li>
                      ))}
                    </ul>
                    <ol style={{ margin: '0.3rem 0 0', paddingLeft: '1.05rem', fontSize: '0.84rem' }}>
                      {scheme.applicationSteps.slice(0, 2).map((step) => (
                        <li key={step}>{step}</li>
                      ))}
                    </ol>
                  </div>
                </FormGrid>

                <dl style={{ margin: '0.5rem 0 0' }}>
                  <KeyValue label="Department" value={scheme.department} />
                  <KeyValue label="Last verified" value={formatDate(scheme.lastVerified)} />
                  {input.annualIncomeInr != null ? (
                    <KeyValue label="Income used in the rules" value={formatMoney(input.annualIncomeInr)} />
                  ) : null}
                </dl>

                <a
                  className="btn btn-outline btn-sm"
                  href={scheme.officialUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  style={{ marginTop: '0.6rem' }}
                >
                  <ExternalLink size={15} aria-hidden />
                  Verify on the official portal
                </a>
              </article>
            )
          })}
        </div>
      )}

      <div style={{ marginTop: '1rem' }}>
        <SectionCard title="How these suggestions are produced">
          <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--color-muted)' }}>
            Eligibility comes from <strong>structured rules</strong> stored with each scheme — land, income, state,
            irrigation, crops, category, organic status. No model may invent a scheme or a link.
          </p>
          <p style={{ margin: '0.5rem 0 0', fontSize: '0.86rem', color: 'var(--color-muted)' }}>
            The “why” text is built from the matched rules. With the{' '}
            <code>recommendGovernmentSchemes</code> function deployed, the model rewrites it from that same output.
          </p>
          <p style={{ margin: '0.5rem 0 0', fontSize: '0.86rem', color: 'var(--color-muted)' }}>
            A suggestion, not an approval. The department decides, and the official portal above is the only
            authoritative source.
          </p>
        </SectionCard>
      </div>
    </>
  )
}
