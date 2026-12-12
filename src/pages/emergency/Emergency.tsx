import { useState } from 'react'
import { CheckCircle2, LifeBuoy, Phone, Send } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import {
  Badge,
  Button,
  Checkbox,
  EmptyState,
  InfoNote,
  LoadingBlock,
  PageHeader,
  SectionCard,
  Select,
  StatusPill,
  TextArea,
  TextInput,
} from '../../components/ui'
import { Callout, FormGrid, ImagePicker } from '../../components/common'
import { useAsync } from '../../hooks/useAsync'
import { createDoc, listDocs, newId } from '../../services/db'
import { HELPLINES } from '../../data/geo'
import { formatDateTime, timeAgo } from '../../lib/format'
import { EMERGENCY_TYPES, type EmergencyRequest, type EmergencyType } from '../../types'

const STATUS_STEPS: EmergencyRequest['status'][] = [
  'submitted',
  'under-review',
  'assistance-assigned',
  'in-progress',
  'resolved',
]

export function Emergency() {
  const { uid, user, profile, toast } = useApp()
  const [saving, setSaving] = useState(false)
  const [consent, setConsent] = useState(false)
  const [form, setForm] = useState({
    type: 'Crop damage' as EmergencyType,
    description: '',
    contactPhone: user?.mobile ?? '',
    images: [] as string[],
  })

  const state = useAsync<EmergencyRequest[]>(async () => {
    if (!uid) return []
    return listDocs<EmergencyRequest>('emergencyRequests', {
      where: [['farmerId', '==', uid]],
      orderBy: [['createdAt', 'desc']],
    })
  }, [uid])

  const requests = state.data ?? []
  const active = requests.filter((request) => request.status !== 'resolved')

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!uid) return
    if (form.description.trim().length < 15) {
      toast('Describe the emergency briefly — what is happening and what you need.', 'error')
      return
    }
    const digits = form.contactPhone.replace(/\D/g, '')
    if (digits.length < 10) {
      toast('Enter a phone number the assistance team can call.', 'error')
      return
    }
    if (!consent) {
      toast('Tick the consent box so responders can see where the problem is.', 'error')
      return
    }
    setSaving(true)
    try {
      const now = Date.now()
      const request: EmergencyRequest = {
        id: newId('emg'),
        farmerId: uid,
        farmerName: profile?.fullName || user?.fullName || 'Farmer',
        contactPhone: form.contactPhone.trim(),
        type: form.type,
        description: form.description.trim(),
        images: form.images,
        location: [profile?.farmLocation?.village, profile?.farmLocation?.district].filter(Boolean).join(', '),
        district: profile?.farmLocation?.district ?? '',
        state: profile?.farmLocation?.state ?? '',
        status: 'submitted',
        updates: [{ at: now, status: 'submitted', note: 'Request received by the AgriGrow platform team.' }],
        routedToAuthority: false,
        createdAt: now,
        updatedAt: now,
      }
      await createDoc<EmergencyRequest>('emergencyRequests', request)
      toast('Emergency request submitted. See the helplines below for immediate official help.')
      setForm({ type: 'Crop damage', description: '', contactPhone: user?.mobile ?? '', images: [] })
      setConsent(false)
      state.reload()
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not submit the request.', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Emergency Assistance"
        subtitle="Log an emergency so the team can coordinate help. For immediate danger, call the helpline."
        badge={<Badge tone="red">{active.length} open request(s)</Badge>}
      />

      <div style={{ marginBottom: '1rem' }}>
        <Callout title="If life or property is at risk, call 112 now" tone="danger" icon={<LifeBuoy size={17} aria-hidden />}>
          An AgriGrow request is stored here and read by the platform team. It does <strong>not</strong> reach a
          government authority. For anything urgent, use the helplines below.
        </Callout>
      </div>

      <SectionCard title="Official helplines" description="Verify locally before relying on them." icon={<Phone size={18} aria-hidden />}>
        <div className="gg-grid-tiles">
          {HELPLINES.map((line) => (
            <div key={line.label} className="card-flat" style={{ padding: '0.7rem 0.8rem' }}>
              <p style={{ margin: 0, fontSize: '0.8rem', fontWeight: 800 }}>{line.label}</p>
              {/^\d[\d-]+$/.test(line.number) ? (
                <a
                  href={`tel:${line.number.replace(/[^0-9+]/g, '')}`}
                  className="btn btn-outline btn-sm"
                  style={{ marginTop: 5, fontWeight: 800 }}
                >
                  <Phone size={14} aria-hidden />
                  {line.number}
                </a>
              ) : (
                <p style={{ margin: '0.2rem 0 0', fontSize: '0.86rem', fontWeight: 700 }}>{line.number}</p>
              )}
              <p style={{ margin: '0.25rem 0 0', fontSize: '0.74rem', color: 'var(--color-muted)' }}>{line.note}</p>
            </div>
          ))}
        </div>
      </SectionCard>

      <div className="gg-grid-panels" style={{ marginTop: '1rem' }}>
        <SectionCard title="Raise request" description="Add photos if they help.">
          <form onSubmit={submit} style={{ display: 'grid', gap: '0.85rem' }}>
            <FormGrid>
              <Select
                label="Emergency type"
                value={form.type}
                onChange={(event) => setForm({ ...form, type: event.target.value as EmergencyType })}
                options={EMERGENCY_TYPES}
              />
              <TextInput
                label="Callback phone number"
                value={form.contactPhone}
                onChange={(event) => setForm({ ...form, contactPhone: event.target.value })}
                inputMode="tel"
                required
              />
            </FormGrid>

            <TextArea
              label="What is the emergency?"
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
              rows={4}
              placeholder="e.g. Pump motor burnt and 2 acres of paddy at flowering have no water since yesterday morning."
              required
            />

            <ImagePicker
              label="Photographs"
              urls={form.images}
              onChange={(images) => setForm({ ...form, images })}
              folder="emergency"
              max={3}
            />

            <Checkbox
              checked={consent}
              onChange={setConsent}
              label="Share my farm location with this request"
              hint={`${profile?.farmLocation?.village || 'Village not set'}, ${profile?.farmLocation?.district || 'district not set'}`}
            />

            <Button type="submit" loading={saving} icon={<Send size={16} aria-hidden />}>
              Submit emergency request
            </Button>
          </form>
        </SectionCard>

        <SectionCard title="My requests" description="Status updates as the team acts.">
          {state.loading ? (
            <LoadingBlock label="Loading your requests…" />
          ) : requests.length === 0 ? (
            <EmptyState title="No requests raised" body="Your requests show here with a status history." icon={<LifeBuoy size={20} />} />
          ) : (
            <div style={{ display: 'grid', gap: '0.7rem' }}>
              {requests.map((request) => {
                const stepIndex = STATUS_STEPS.indexOf(request.status)
                return (
                  <article key={request.id} className="card-flat" style={{ padding: '0.75rem 0.85rem' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                      <strong style={{ fontSize: '0.9rem' }}>{request.type}</strong>
                      <StatusPill status={request.status} />
                      {request.routedToAuthority ? (
                        <Badge tone="green">Acknowledged by authority</Badge>
                      ) : (
                        <Badge tone="grey">Not forwarded to an authority</Badge>
                      )}
                    </div>
                    <p style={{ margin: '0.3rem 0 0', fontSize: '0.85rem' }}>{request.description}</p>
                    <p style={{ margin: '0.25rem 0 0', fontSize: '0.75rem', color: 'var(--color-muted)' }}>
                      {request.location || 'Location not shared'} · raised {timeAgo(request.createdAt)}
                    </p>

                    <div style={{ display: 'flex', gap: 4, marginTop: '0.5rem', flexWrap: 'wrap' }} aria-hidden>
                      {STATUS_STEPS.map((step, index) => (
                        <span
                          key={step}
                          style={{
                            flex: '1 1 44px',
                            height: 6,
                            borderRadius: 999,
                            background: index <= stepIndex ? 'var(--color-primary-ink)' : '#e6ede3',
                          }}
                          title={step}
                        />
                      ))}
                    </div>

                    <ol style={{ margin: '0.5rem 0 0', paddingLeft: '1.05rem', fontSize: '0.78rem', color: 'var(--color-muted)' }}>
                      {request.updates.map((update, index) => (
                        <li key={`${update.at}_${index}`}>
                          {formatDateTime(update.at)} · {update.status.replace(/-/g, ' ')} — {update.note}
                        </li>
                      ))}
                    </ol>
                  </article>
                )
              })}
            </div>
          )}
        </SectionCard>
      </div>

      <div style={{ marginTop: '1rem' }}>
        <InfoNote tone="info" title="What happens after you submit">
          The team sees it in the admin console and updates the status. No official integration is connected, so the
          “forwarded to authority” badge stays grey.{' '}
          <CheckCircle2 size={14} aria-hidden />{' '}
          For crop-loss compensation, also tell your village administrative officer.
        </InfoNote>
      </div>
    </>
  )
}
