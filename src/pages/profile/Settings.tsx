import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, BellRing, CloudSun, Database, Globe, Lock, LogOut, MapPin, ShieldCheck } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import {
  Badge,
  Button,
  Checkbox,
  InfoNote,
  PageHeader,
  SectionCard,
  Select,
  TextInput,
} from '../../components/ui'
import { FormGrid, KeyValue } from '../../components/common'
import { authService } from '../../services/auth'
import { dataMode, resetDemoData } from '../../services/db'
import { enableBrowserPush, pushSupport } from '../../services/notifications'
import { tamilCoverage, LANGUAGES } from '../../i18n'
import type { LanguageCode, NotificationPrefs } from '../../types'

const DEFAULT_PREFS: NotificationPrefs = {
  order: true,
  payment: true,
  pickup: true,
  weather: true,
  disaster: true,
  price: true,
  demand: true,
  scheme: true,
  voucher: true,
  community: true,
  emergency: true,
  push: false,
  email: false,
  sms: false,
}

const CATEGORY_LABELS: Array<{ key: keyof NotificationPrefs; label: string; hint: string }> = [
  { key: 'order', label: 'Orders', hint: 'New orders, accept / reject, buyer messages' },
  { key: 'payment', label: 'Payments', hint: 'Settlement and payment verification updates' },
  { key: 'pickup', label: 'Pickup and delivery', hint: 'Transporter assigned, pickup scheduled, delivered' },
  { key: 'price', label: 'Fair price', hint: 'AI price guidance and market movement' },
  { key: 'demand', label: 'Demand forecasts', hint: 'Weekly demand alerts for your crops' },
  { key: 'weather', label: 'Weather alerts', hint: 'Rainfall, heat, wind and dry-spell thresholds' },
  { key: 'disaster', label: 'Disaster warnings', hint: 'Cyclone, flood and pest outbreak alerts' },
  { key: 'emergency', label: 'Emergency updates', hint: 'Status changes on your own requests' },
  { key: 'scheme', label: 'Government schemes', hint: 'New schemes and application windows' },
  { key: 'voucher', label: 'Vouchers and rewards', hint: 'New offers from verified partners' },
  { key: 'community', label: 'Community replies', hint: 'Answers to your questions' },
]

export function Settings() {
  const { user, profile, uid, language, setLanguage, saveUser, saveProfile, signOut, toast } = useApp()
  const navigate = useNavigate()

  const [prefs, setPrefs] = useState<NotificationPrefs>({ ...DEFAULT_PREFS, ...(user?.notificationPrefs ?? {}) })
  const [savingPrefs, setSavingPrefs] = useState(false)
  const [passwords, setPasswords] = useState({ current: '', next: '', confirm: '' })
  const [passwordBusy, setPasswordBusy] = useState(false)
  const [locating, setLocating] = useState(false)
  const [pushBusy, setPushBusy] = useState(false)

  useEffect(() => {
    if (user?.notificationPrefs) setPrefs({ ...DEFAULT_PREFS, ...user.notificationPrefs })
  }, [user?.notificationPrefs])

  const savePrefs = async () => {
    setSavingPrefs(true)
    try {
      await saveUser({ notificationPrefs: prefs })
      toast('Notification preferences saved.')
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not save preferences.', 'error')
    } finally {
      setSavingPrefs(false)
    }
  }

  const changePassword = async (event: React.FormEvent) => {
    event.preventDefault()
    if (passwords.next.length < 8) {
      toast('The new password must be at least 8 characters.', 'error')
      return
    }
    if (passwords.next !== passwords.confirm) {
      toast('The two new passwords do not match.', 'error')
      return
    }
    setPasswordBusy(true)
    try {
      await authService.changePassword(passwords.current, passwords.next)
      setPasswords({ current: '', next: '', confirm: '' })
      toast('Password changed.')
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not change the password.', 'error')
    } finally {
      setPasswordBusy(false)
    }
  }

  const shareLocation = () => {
    if (!('geolocation' in navigator)) {
      toast('This browser cannot share a location.', 'error')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          await saveProfile({
            farmLocation: {
              ...(profile?.farmLocation ?? { village: '', district: '', state: '' }),
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
            },
          })
          toast('Precise farm location saved. You can remove it at any time.')
        } catch (caught) {
          toast(caught instanceof Error ? caught.message : 'Could not save the location.', 'error')
        } finally {
          setLocating(false)
        }
      },
      (error) => {
        setLocating(false)
        toast(
          error.code === error.PERMISSION_DENIED
            ? 'Location permission denied. The village-level forecast is used instead.'
            : 'Could not read your location.',
          'error',
        )
      },
      { timeout: 10_000 },
    )
  }

  const clearLocation = async () => {
    try {
      await saveProfile({
        farmLocation: {
          ...(profile?.farmLocation ?? { village: '', district: '', state: '' }),
          latitude: undefined,
          longitude: undefined,
        },
      })
      toast('Precise coordinates removed.')
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not clear the location.', 'error')
    }
  }

  return (
    <>
      <PageHeader
        title="Settings"
        subtitle="Password, notifications, language, location and account security."
        badge={dataMode === 'demo' ? <Badge tone="amber">Demo mode</Badge> : <Badge tone="green">Firebase live</Badge>}
      />

      <div className="gg-grid-panels">
        <SectionCard title="Language" icon={<Globe size={18} aria-hidden />}>
          <Select
            label="Interface language"
            value={language}
            onChange={(event) => setLanguage(event.target.value as LanguageCode)}
            options={LANGUAGES.map((item) => ({ value: item.code, label: item.native }))}
            hint="Articles and official scheme text stay in English."
          />
          <p className="hint" style={{ marginTop: 6 }}>
            Tamil coverage of interface strings: {tamilCoverage()}%. Adding a new language means adding one dictionary in{' '}
            <code>src/i18n</code> — nothing else in the app is language-aware.
          </p>
        </SectionCard>

        <SectionCard title="Change password" icon={<Lock size={18} aria-hidden />}>
          <form onSubmit={changePassword} style={{ display: 'grid', gap: '0.7rem' }}>
            <TextInput
              label="Current password"
              type="password"
              value={passwords.current}
              onChange={(event) => setPasswords({ ...passwords, current: event.target.value })}
              autoComplete="current-password"
              required
            />
            <TextInput
              label="New password"
              type="password"
              value={passwords.next}
              onChange={(event) => setPasswords({ ...passwords, next: event.target.value })}
              autoComplete="new-password"
              hint="At least 8 characters."
              required
            />
            <TextInput
              label="Confirm new password"
              type="password"
              value={passwords.confirm}
              onChange={(event) => setPasswords({ ...passwords, confirm: event.target.value })}
              autoComplete="new-password"
              required
            />
            <Button type="submit" loading={passwordBusy}>
              Update password
            </Button>
          </form>
        </SectionCard>
      </div>

      <div style={{ marginTop: '1rem' }}>
        <SectionCard
          title="Notification preferences"
          description="In-app always works. Push, email and SMS need a provider."
          icon={<Bell size={18} aria-hidden />}
          actions={
            <Button size="sm" onClick={savePrefs} loading={savingPrefs}>
              Save preferences
            </Button>
          }
        >
          <div style={{ display: 'grid', gap: '0.55rem' }}>
            {CATEGORY_LABELS.map((category) => (
              <div
                key={category.key}
                style={{
                  display: 'flex',
                  gap: 10,
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  padding: '0.45rem 0',
                  borderBottom: '1px solid #eef2ec',
                }}
              >
                <div>
                  <p style={{ margin: 0, fontWeight: 700, fontSize: '0.88rem' }}>{category.label}</p>
                  <p style={{ margin: 0, fontSize: '0.76rem', color: 'var(--color-muted)' }}>{category.hint}</p>
                </div>
                <input
                  type="checkbox"
                  checked={Boolean(prefs[category.key])}
                  onChange={(event) => setPrefs({ ...prefs, [category.key]: event.target.checked })}
                  aria-label={`${category.label} notifications`}
                  style={{ width: 24, height: 24, accentColor: '#1b7237', flexShrink: 0 }}
                />
              </div>
            ))}
          </div>

          <div style={{ marginTop: '0.9rem', display: 'grid', gap: '0.6rem' }}>
            <p style={{ margin: 0, fontWeight: 800, fontSize: '0.88rem' }}>Channels</p>
            <div className="gg-grid-tiles" style={{ gap: '0.55rem' }}>
              <Checkbox
                checked={prefs.push}
                onChange={(next) => setPrefs({ ...prefs, push: next })}
                label="Browser push"
                hint={pushSupport().supported ? 'Needs permission and an FCM VAPID key.' : 'Not supported by this browser.'}
              />
              <Checkbox
                checked={prefs.email}
                onChange={(next) => setPrefs({ ...prefs, email: next })}
                label="Email"
                hint="Sent by Cloud Functions once a mail provider is configured."
              />
              <Checkbox
                checked={prefs.sms}
                onChange={(next) => setPrefs({ ...prefs, sms: next })}
                label="SMS"
                hint="Needs an SMS provider key in the Cloud Functions environment."
              />
            </div>
            <div>
              <Button
                size="sm"
                variant="outline"
                icon={<BellRing size={15} aria-hidden />}
                loading={pushBusy}
                disabled={!uid}
                onClick={async () => {
                  if (!uid) return
                  setPushBusy(true)
                  const result = await enableBrowserPush(uid)
                  setPushBusy(false)
                  toast(result.message, result.ok ? 'success' : 'error')
                }}
              >
                Enable browser push on this device
              </Button>
            </div>
          </div>
        </SectionCard>
      </div>

      <div className="gg-grid-panels" style={{ marginTop: '1rem' }}>
        <SectionCard title="Location permission" icon={<MapPin size={18} aria-hidden />}>
          <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--color-muted)' }}>
            Village and district are enough. Exact coordinates help slightly. Optional, removable any time.
          </p>
          <dl style={{ margin: '0.6rem 0 0' }}>
            <KeyValue label="Village" value={profile?.farmLocation?.village || 'Not set'} />
            <KeyValue label="District" value={profile?.farmLocation?.district || 'Not set'} />
            <KeyValue
              label="Precise coordinates"
              value={
                profile?.farmLocation?.latitude && profile?.farmLocation?.longitude
                  ? `${profile.farmLocation.latitude.toFixed(3)}, ${profile.farmLocation.longitude.toFixed(3)}`
                  : 'Not shared'
              }
            />
          </dl>
          <div style={{ display: 'flex', gap: 6, marginTop: '0.7rem', flexWrap: 'wrap' }}>
            <Button size="sm" variant="outline" onClick={shareLocation} loading={locating} icon={<MapPin size={15} aria-hidden />}>
              Share precise location
            </Button>
            {profile?.farmLocation?.latitude ? (
              <Button size="sm" variant="ghost" onClick={clearLocation}>
                Remove coordinates
              </Button>
            ) : null}
          </div>
        </SectionCard>

        <SectionCard title="Privacy" icon={<ShieldCheck size={18} aria-hidden />}>
          <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.86rem', color: 'var(--color-muted)', display: 'grid', gap: 5 }}>
            <li>Public QR pages show your name, village and district — never your phone number, address or farmer ID.</li>
            <li>Community posts show your name and village only.</li>
            <li>Emergency and crop-damage reports are readable by you and authorised administrators, not other farmers.</li>
            <li>Bank details, if you add them, are never shown on any public page.</li>
            <li>Notifications are readable only by the intended recipient.</li>
          </ul>
          <p style={{ margin: '0.6rem 0 0', fontSize: '0.82rem' }}>
            Security rules enforcing this are in <code>firebase/firestore.rules</code>.
          </p>
        </SectionCard>

        <SectionCard title="Account and security" icon={<ShieldCheck size={18} aria-hidden />}>
          <dl style={{ margin: 0 }}>
            <KeyValue label="Signed in as" value={user?.email ?? '—'} />
            <KeyValue label="Farmer ID" value={profile?.farmerId ?? '—'} />
            <KeyValue label="Data mode" value={dataMode === 'demo' ? 'Browser-local demo store' : 'Cloud Firestore'} />
            <KeyValue label="Session" value={authService.usingFirebase ? 'Firebase Authentication' : 'Demo session (this browser)'} />
          </dl>
          <div style={{ display: 'flex', gap: 6, marginTop: '0.8rem', flexWrap: 'wrap' }}>
            <Button
              size="sm"
              variant="danger"
              icon={<LogOut size={15} aria-hidden />}
              onClick={async () => {
                await signOut()
                navigate('/login')
              }}
            >
              Log out
            </Button>
            {dataMode === 'demo' ? (
              <Button
                size="sm"
                variant="outline"
                icon={<Database size={15} aria-hidden />}
                onClick={() => {
                  resetDemoData()
                  toast('Demo data cleared. Reload the page to reseed the sample farm.')
                }}
              >
                Reset demo data
              </Button>
            ) : null}
          </div>
        </SectionCard>
      </div>

      <div style={{ marginTop: '1rem' }}>
        <InfoNote tone="info" title="Server-side configuration" icon={<CloudSun size={15} aria-hidden />}>
          Gemini, weather, payment, SMS and AGMARKNET keys are Cloud Functions secrets, not browser values. Set them with{' '}
          <code>firebase functions:secrets:set KEY</code> and they never reach this bundle. See the README section
          “Server-side configuration”.
        </InfoNote>
      </div>

      <div style={{ marginTop: '1rem' }}>
        <SectionCard title="Contact details" description="The number used for order calls.">
          <FormGrid>
            <TextInput
              label="Mobile number"
              value={user?.mobile ?? ''}
              onChange={async (event) => {
                try {
                  await saveUser({ mobile: event.target.value })
                } catch (caught) {
                  toast(caught instanceof Error ? caught.message : 'Could not save the number.', 'error')
                }
              }}
              inputMode="tel"
              hint="Saved as you type. Changing it later needs re-verification."
            />
            <TextInput label="Email address" value={user?.email ?? ''} readOnly hint="Contact support to change this in this build." />
          </FormGrid>
        </SectionCard>
      </div>
    </>
  )
}
