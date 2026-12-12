import { useMemo, useState } from 'react'
import { AlertTriangle, Camera, CloudRain, Flame, Leaf, Send, Wind } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import {
  Badge,
  Button,
  Checkbox,
  EmptyState,
  ErrorBlock,
  InfoNote,
  LoadingBlock,
  PageHeader,
  SectionCard,
  Select,
  StatusPill,
  TextArea,
  TextInput,
} from '../../components/ui'
import { FormGrid, ImagePicker, StatCard } from '../../components/common'
import { useAsync } from '../../hooks/useAsync'
import { createDoc, listDocs, newId } from '../../services/db'
import { ALL_CROPS } from '../../data/geo'
import { formatDate, formatDateTime, timeAgo, todayIso } from '../../lib/format'
import type { DisasterReport, DisasterType, WeatherAlert } from '../../types'

const DISASTER_TYPES: DisasterType[] = [
  'Flood',
  'Drought',
  'Cyclone',
  'Heavy rainfall',
  'Pest outbreak',
  'Crop damage',
  'Other',
]

const GUIDES: Array<{
  id: string
  title: string
  icon: typeof CloudRain
  before: string[]
  during: string[]
  after: string[]
}> = [
  {
    id: 'flood',
    title: 'Flood',
    icon: CloudRain,
    before: [
      'Move harvested bags and pumps to the highest ground you have access to.',
      'Photograph standing crops with a dated reference — crop-loss compensation needs evidence.',
      'Keep seeds, fertiliser and pesticide above expected water level, never on the floor.',
    ],
    during: [
      'Do not enter a field with flowing water or a live pump connection.',
      'Switch off the pump starter and the main board before water reaches the shed.',
      'Keep cattle and goats on raised ground with dry fodder.',
    ],
    after: [
      'Drain standing water through the lowest corner; do not let it sit for days.',
      'Wash silt off young plants and check for root rot within 48 hours.',
      'Report the damage with photos, survey number and affected area to your village administrative officer.',
    ],
  },
  {
    id: 'drought',
    title: 'Drought / dry spell',
    icon: Flame,
    before: [
      'Mulch to slow evaporation; even a straw layer helps vegetables significantly.',
      'Prioritise drip for high-value blocks and the youngest plants.',
      'Check borewell yield now and plan the next three weeks before it drops.',
    ],
    during: [
      'Irrigate early morning or after 6 pm, never at midday.',
      'Delay top-dressing fertiliser — it is wasted on dry soil.',
      'Try not to hoe deeply; it breaks the surface roots.',
    ],
    after: [
      'Re-plan the cropping pattern towards shorter-duration or drought-tolerant varieties.',
      'Record the yield loss for crop insurance (PMFBY) claims within the notified window.',
      'Ask your block agriculture office about drought relief and fodder assistance.',
    ],
  },
  {
    id: 'cyclone',
    title: 'Cyclone / storm',
    icon: Wind,
    before: [
      'Stake banana and tall crops; check shade net anchors.',
      'Harvest whatever is mature enough to move — a ripe crop is lost, a green one may survive.',
      'Charge your phone and torch, and store drinking water.',
    ],
    during: [
      'Stay indoors, away from windows and from the field.',
      'Do not touch fallen power lines; report them to the electricity board.',
      'Keep livestock sheltered and away from trees that can come down.',
    ],
    after: [
      'Photograph damage before clearing anything for insurance and relief.',
      'Remove broken branches and standing water; watch for fungal disease in the following week.',
      'Report damage to the village office and the agriculture department within the notified period.',
    ],
  },
  {
    id: 'pest',
    title: 'Pest outbreak',
    icon: Leaf,
    before: [
      'Scout twice a week: look under leaves, at growing tips and at the base of the stem.',
      'Keep a small notebook with dates — an outbreak pattern becomes visible only on paper.',
      'Avoid routine calendar spraying; it kills the natural predators that keep pests down.',
    ],
    during: [
      'Hand-remove and destroy heavily infested plants before the population spreads.',
      'Use sticky traps and light traps to measure the population rather than guessing.',
      'Contact the Kisan Call Centre (1800-180-1551) or your block officer before any chemical application, and follow the label exactly.',
    ],
    after: [
      'Record which treatment worked, the dose and the date.',
      'Plan rotation so a susceptible crop does not return to the same plot next season.',
      'Share the outcome in the farmer community — it is how a district learns faster than its advisory system.',
    ],
  },
]

export function Disaster() {
  const { uid, user, profile, toast } = useApp()
  const [consent, setConsent] = useState(false)
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    disasterType: 'Crop damage' as DisasterType,
    affectedCrop: profile?.mainCrops?.[0] ?? '',
    affectedAreaAcres: '',
    description: '',
    incidentDate: todayIso(),
    images: [] as string[],
  })

  const alertsState = useAsync<WeatherAlert[]>(async () => {
    return listDocs<WeatherAlert>('weatherAlerts', { orderBy: [['createdAt', 'desc']], limitTo: 12 })
  }, [])

  const reportsState = useAsync<DisasterReport[]>(async () => {
    if (!uid) return []
    return listDocs<DisasterReport>('disasterReports', {
      where: [['farmerId', '==', uid]],
      orderBy: [['createdAt', 'desc']],
    })
  }, [uid])

  const districtAlerts = useMemo(() => {
    const district = profile?.farmLocation?.district
    const rows = alertsState.data ?? []
    if (!district) return rows
    const local = rows.filter((alert) => alert.district === district)
    return local.length ? local : rows
  }, [alertsState.data, profile?.farmLocation?.district])

  const reports = reportsState.data ?? []
  const totalAffected = reports.reduce((sum, report) => sum + (report.affectedAreaAcres || 0), 0)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!uid) return
    if (form.description.trim().length < 15) {
      toast('Describe the damage in a little more detail — it is used for assessment.', 'error')
      return
    }
    if (!form.affectedAreaAcres || Number(form.affectedAreaAcres) <= 0) {
      toast('Enter the affected area in acres.', 'error')
      return
    }
    if (!consent) {
      toast('Tick the consent box so the report can include your location.', 'error')
      return
    }
    setSaving(true)
    try {
      const now = Date.now()
      const report: DisasterReport = {
        id: newId('dmg'),
        farmerId: uid,
        farmerName: profile?.fullName || user?.fullName || 'Farmer',
        disasterType: form.disasterType,
        affectedCrop: form.affectedCrop,
        affectedAreaAcres: Number(form.affectedAreaAcres),
        description: form.description.trim(),
        incidentDate: form.incidentDate,
        images: form.images,
        location: [profile?.farmLocation?.village, profile?.farmLocation?.district].filter(Boolean).join(', '),
        district: profile?.farmLocation?.district ?? '',
        state: profile?.farmLocation?.state ?? '',
        status: 'submitted',
        createdAt: now,
        updatedAt: now,
      }
      await createDoc<DisasterReport>('disasterReports', report)
      toast('Damage reported. An administrator can now review it.')
      setForm({
        disasterType: 'Crop damage',
        affectedCrop: profile?.mainCrops?.[0] ?? '',
        affectedAreaAcres: '',
        description: '',
        incidentDate: todayIso(),
        images: [],
      })
      setConsent(false)
      reportsState.reload()
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not submit the damage report.', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Disaster Management"
        subtitle="Alerts for your district, guides and crop-damage reports."
        badge={<Badge tone="amber">Rule-based alerts</Badge>}
      />

      <div className="gg-grid-stats" style={{ marginBottom: '1rem' }}>
        <StatCard label="Active alerts" value={districtAlerts.length} icon={<AlertTriangle size={18} />} tone={districtAlerts.length ? 'amber' : 'green'} />
        <StatCard label="Reports submitted" value={reports.length} icon={<Camera size={18} />} tone="blue" />
        <StatCard label="Area reported" value={`${totalAffected.toFixed(1)} acres`} tone="amber" />
        <StatCard label="Resolved reports" value={reports.filter((report) => report.status === 'closed').length} tone="green" />
      </div>

      <div className="gg-grid-panels">
        <SectionCard title="Alerts in your district" description="Saved when a threshold was crossed.">
          {alertsState.loading ? (
            <LoadingBlock label="Loading stored alerts…" />
          ) : alertsState.error ? (
            <ErrorBlock message={alertsState.error} onRetry={alertsState.reload} />
          ) : districtAlerts.length === 0 ? (
            <EmptyState
              title="No stored alerts"
              body="Refresh the Weather page to collect alerts."
            />
          ) : (
            <div style={{ display: 'grid', gap: '0.6rem' }}>
              {districtAlerts.map((alert) => (
                <article
                  key={alert.id}
                  style={{
                    border: `1px solid ${alert.severity === 'severe' ? '#f4cfcd' : '#f0e0ae'}`,
                    background: alert.severity === 'severe' ? '#fdf0ef' : '#fdf6e3',
                    borderRadius: 10,
                    padding: '0.65rem 0.75rem',
                  }}
                >
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <Badge tone={alert.severity === 'severe' ? 'red' : 'amber'}>{alert.type}</Badge>
                    <strong style={{ fontSize: '0.88rem' }}>{alert.headline}</strong>
                  </div>
                  <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem' }}>{alert.detail}</p>
                  <p style={{ margin: '0.25rem 0 0', fontSize: '0.72rem', color: 'var(--color-muted)' }}>
                    {alert.district} · {formatDateTime(alert.createdAt)} · {alert.source}
                  </p>
                </article>
              ))}
            </div>
          )}
          <div style={{ marginTop: '0.8rem' }}>
            <InfoNote tone="warn" title="Not an official warning">
              From AgriGrow's own thresholds. For official warnings follow the IMD and your district administration.
            </InfoNote>
          </div>
        </SectionCard>

        <SectionCard title="Report crop damage" description="Saved for assessment. This is not a government compensation claim." icon={<Camera size={18} aria-hidden />}>
          <form onSubmit={submit} style={{ display: 'grid', gap: '0.85rem' }}>
            <FormGrid>
              <Select
                label="Disaster type"
                value={form.disasterType}
                onChange={(event) => setForm({ ...form, disasterType: event.target.value as DisasterType })}
                options={DISASTER_TYPES}
              />
              <TextInput
                label="Affected crop"
                value={form.affectedCrop}
                onChange={(event) => setForm({ ...form, affectedCrop: event.target.value })}
                list="disaster-crops"
              />
              <datalist id="disaster-crops">
                {ALL_CROPS.map((crop) => (
                  <option key={crop} value={crop} />
                ))}
              </datalist>
              <TextInput
                label="Affected area (acres)"
                type="number"
                min={0}
                step="0.1"
                value={form.affectedAreaAcres}
                onChange={(event) => setForm({ ...form, affectedAreaAcres: event.target.value })}
                required
              />
              <TextInput
                label="Date of incident"
                type="date"
                max={todayIso()}
                value={form.incidentDate}
                onChange={(event) => setForm({ ...form, incidentDate: event.target.value })}
                required
              />
            </FormGrid>

            <TextArea
              label="What happened?"
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              rows={4}
              placeholder="Crop stage, extent of damage, water depth or wind effect, and anything already reported to the village office."
              required
            />

            <ImagePicker
              label="Damage photographs"
              urls={form.images}
              onChange={(images) => setForm({ ...form, images })}
              folder="disaster"
              max={4}
              hint="Whole plot plus a close-up. Dated photos help."
            />

            <Checkbox
              checked={consent}
              onChange={setConsent}
              label="Share my farm location with this report"
              hint={`${profile?.farmLocation?.village || 'Village not set'}, ${profile?.farmLocation?.district || 'district not set'}. Used only for assessment and never shown publicly.`}
            />

            <Button type="submit" loading={saving} icon={<Send size={16} aria-hidden />}>
              Submit damage report
            </Button>
          </form>
        </SectionCard>
      </div>

      <div style={{ marginTop: '1rem' }}>
        <SectionCard title="My reports" description="An administrator updates the status.">
          {reportsState.loading ? (
            <LoadingBlock />
          ) : reports.length === 0 ? (
            <EmptyState title="No reports yet" body="Your reports show here with their status." />
          ) : (
            <div className="table-wrap">
              <table className="gg">
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>Crop</th>
                    <th>Area</th>
                    <th>Incident date</th>
                    <th>Status</th>
                    <th>Submitted</th>
                  </tr>
                </thead>
                <tbody>
                  {reports.map((report) => (
                    <tr key={report.id}>
                      <td>{report.disasterType}</td>
                      <td>{report.affectedCrop || '—'}</td>
                      <td>{report.affectedAreaAcres} acres</td>
                      <td>{formatDate(report.incidentDate)}</td>
                      <td>
                        <StatusPill status={report.status} />
                      </td>
                      <td>{timeAgo(report.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      </div>

      <div style={{ marginTop: '1rem' }}>
        <SectionCard title="Preparedness guides" description="Steps that hold up in a real event.">
          <div className="gg-grid-tiles">
            {GUIDES.map((guide) => {
              const Icon = guide.icon
              return (
                <article key={guide.id} className="card-flat" style={{ padding: '0.85rem' }}>
                  <h3 style={{ display: 'flex', gap: 6, alignItems: 'center', fontSize: '0.98rem' }}>
                    <Icon size={17} aria-hidden />
                    {guide.title}
                  </h3>
                  {(['before', 'during', 'after'] as const).map((phase) => (
                    <div key={phase} style={{ marginTop: '0.5rem' }}>
                      <p style={{ margin: 0, fontSize: '0.76rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--color-muted)' }}>
                        {phase}
                      </p>
                      <ul style={{ margin: '0.2rem 0 0', paddingLeft: '1rem', fontSize: '0.82rem' }}>
                        {guide[phase].map((item) => (
                          <li key={item}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  ))}
                </article>
              )
            })}
          </div>
        </SectionCard>
      </div>
    </>
  )
}
