import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { BadgeCheck, Mail, MapPin, Phone, Save, ShieldCheck, User } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import {
  Badge,
  Button,
  InfoNote,
  LoadingBlock,
  PageHeader,
  Progress,
  SectionCard,
  Select,
  TextArea,
  TextInput,
} from '../../components/ui'
import { FormGrid, KeyValue, MapLink, PhotoInput } from '../../components/common'
import { useAsync } from '../../hooks/useAsync'
import { authService } from '../../services/auth'
import { listDocs } from '../../services/db'
import { LANGUAGES } from '../../i18n'
import { DISTRICTS, STATES } from '../../data/geo'
import { formatDate } from '../../lib/format'
import type { LanguageCode, Order, Product } from '../../types'

export function Profile() {
  const { uid, user, profile, dataMode, saveUser, saveProfile, refreshUser, toast } = useApp()
  const [saving, setSaving] = useState(false)
  const [otpState, setOtpState] = useState<{ verificationId: string } | null>(null)
  const [otpCode, setOtpCode] = useState('')
  const [authBusy, setAuthBusy] = useState(false)
  const [form, setForm] = useState({
    fullName: user?.fullName ?? '',
    mobile: user?.mobile ?? '',
    address: user?.address ?? '',
    village: user?.village ?? '',
    district: user?.district ?? '',
    state: user?.state ?? '',
    language: (user?.language ?? 'en') as LanguageCode,
  })

  useEffect(() => {
    if (!user) return
    setForm({
      fullName: user.fullName,
      mobile: user.mobile,
      address: user.address,
      village: user.village,
      district: user.district,
      state: user.state,
      language: user.language,
    })
  }, [user])

  const activity = useAsync(async () => {
    if (!uid) return { products: [] as Product[], orders: [] as Order[] }
    const [products, orders] = await Promise.all([
      listDocs<Product>('products', { where: [['farmerId', '==', uid]] }),
      listDocs<Order>('orders', { where: [['farmerId', '==', uid]] }),
    ])
    return { products, orders }
  }, [uid])

  if (!user || !profile) {
    return (
      <>
        <PageHeader title="My Profile" />
        <LoadingBlock label="Loading your account…" />
      </>
    )
  }

  const districts = DISTRICTS[form.state] ?? []

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    setSaving(true)
    try {
      await saveUser({
        fullName: form.fullName.trim(),
        mobile: form.mobile.trim(),
        address: form.address.trim(),
        village: form.village.trim(),
        district: form.district,
        state: form.state,
        language: form.language,
      })
      await saveProfile({
        fullName: form.fullName.trim(),
        farmLocation: {
          ...profile.farmLocation,
          village: form.village.trim() || profile.farmLocation.village,
          district: form.district || profile.farmLocation.district,
          state: form.state || profile.farmLocation.state,
        },
      })
      toast('Profile updated.')
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not save your profile.', 'error')
    } finally {
      setSaving(false)
    }
  }

  const checkEmail = async () => {
    setAuthBusy(true)
    try {
      const verified = await authService.syncEmailVerification(user.uid)
      await refreshUser()
      toast(
        verified
          ? 'Email verified and recorded on your account.'
          : 'Firebase still reports this email as unverified. Open the link in the verification email first.',
        verified ? 'success' : 'error',
      )
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not check verification.', 'error')
    } finally {
      setAuthBusy(false)
    }
  }

  const resendEmail = async () => {
    setAuthBusy(true)
    try {
      await authService.resendEmailVerification()
      toast('Verification email sent.')
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not send the verification email.', 'error')
    } finally {
      setAuthBusy(false)
    }
  }

  const startOtp = async () => {
    setAuthBusy(true)
    try {
      const verificationId = await authService.startPhoneVerification(user.mobile, 'recaptcha-container')
      setOtpState({ verificationId })
      toast('OTP sent. Enter the code to verify your number.')
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not start phone verification.', 'error')
    } finally {
      setAuthBusy(false)
    }
  }

  const confirmOtp = async () => {
    if (!otpState) return
    setAuthBusy(true)
    try {
      await authService.confirmPhoneOtp(user.uid, otpState.verificationId, otpCode)
      await refreshUser()
      setOtpState(null)
      setOtpCode('')
      toast('Phone number verified.')
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'That OTP was not accepted.', 'error')
    } finally {
      setAuthBusy(false)
    }
  }

  const products = activity.data?.products ?? []
  const orders = activity.data?.orders ?? []

  return (
    <>
      <PageHeader
        title="My Profile"
        subtitle="Your details, verification and farm summary."
        badge={
          profile.verificationStatus === 'verified' ? (
            <Badge tone="green">
              <BadgeCheck size={13} aria-hidden />
              Verified farmer
            </Badge>
          ) : (
            <Badge tone="amber">Verification pending</Badge>
          )
        }
      />

      <div className="gg-grid-panels">
        <SectionCard title="Account" icon={<User size={18} aria-hidden />}>
          <PhotoInput
            photoURL={user.photoURL || profile.photoURL}
            name={user.fullName}
            onChange={async (url) => {
              try {
                await saveUser({ photoURL: url })
                await saveProfile({ photoURL: url })
                toast('Profile photo updated.')
              } catch (caught) {
                toast(caught instanceof Error ? caught.message : 'Could not save the photo.', 'error')
              }
            }}
          />
          <dl style={{ margin: '0.8rem 0 0' }}>
            <KeyValue label="Farmer ID" value={<code>{profile.farmerId}</code>} />
            <KeyValue label="Email" value={user.email} />
            <KeyValue label="Email verified" value={user.emailVerified ? 'Yes' : 'Not yet'} />
            <KeyValue label="Phone verified" value={user.phoneVerified ? 'Yes' : 'Not yet'} />
            <KeyValue label="Role" value={<Badge tone="grey">{user.role}</Badge>} />
            <KeyValue label="Member since" value={formatDate(user.createdAt)} />
          </dl>
          <div style={{ marginTop: '0.7rem' }}>
            <Progress value={profile.profileCompletion} label={`Profile completion ${profile.profileCompletion}%`} />
            <Link className="btn btn-outline btn-sm" to="/app/farm" style={{ marginTop: 8 }}>
              Edit farm details
            </Link>
          </div>
        </SectionCard>

        <SectionCard title="Verification" icon={<ShieldCheck size={18} aria-hidden />}>
          <div style={{ display: 'grid', gap: '0.8rem' }}>
            <div>
              <p style={{ margin: 0, fontWeight: 800, fontSize: '0.9rem', display: 'flex', gap: 6, alignItems: 'center' }}>
                <Mail size={16} aria-hidden />
                Email address
              </p>
              <p style={{ margin: '0.2rem 0 0.5rem', fontSize: '0.85rem', color: 'var(--color-muted)' }}>
                {user.emailVerified
                  ? 'Verified. Order confirmations and scheme updates can reach this address once a mail provider is configured.'
                  : 'Not verified yet. Verify it so account recovery and order updates reach you.'}
              </p>
              {!user.emailVerified ? (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <Button size="sm" variant="outline" onClick={resendEmail} loading={authBusy}>
                    Resend email
                  </Button>
                  <Button size="sm" onClick={checkEmail} loading={authBusy}>
                    {dataMode === 'demo' ? 'I have verified (demo)' : 'I have verified'}
                  </Button>
                </div>
              ) : null}
            </div>

            <div>
              <p style={{ margin: 0, fontWeight: 800, fontSize: '0.9rem', display: 'flex', gap: 6, alignItems: 'center' }}>
                <Phone size={16} aria-hidden />
                Mobile number
              </p>
              <p style={{ margin: '0.2rem 0 0.5rem', fontSize: '0.85rem', color: 'var(--color-muted)' }}>
                {user.phoneVerified
                  ? 'Verified by OTP.'
                  : 'Phone OTP runs through Firebase Authentication. Without a configured project the portal says so instead of pretending an SMS was sent.'}
              </p>
              {!user.phoneVerified ? (
                otpState ? (
                  <div style={{ display: 'grid', gap: 6 }}>
                    <TextInput
                      label="Enter the 6-digit OTP"
                      value={otpCode}
                      onChange={(event) => setOtpCode(event.target.value)}
                      inputMode="numeric"
                      maxLength={6}
                    />
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <Button size="sm" onClick={confirmOtp} loading={authBusy}>
                        Confirm OTP
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => setOtpState(null)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <Button size="sm" variant="outline" onClick={startOtp} loading={authBusy}>
                    Verify {user.mobile || 'phone number'}
                  </Button>
                )
              ) : null}
              <div id="recaptcha-container" aria-hidden />
            </div>

            <div>
              <p style={{ margin: 0, fontWeight: 800, fontSize: '0.9rem' }}>Farmer verification</p>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: 'var(--color-muted)' }}>
                {profile.verificationStatus === 'verified'
                  ? 'Your account has been reviewed by an administrator.'
                  : 'Pending review. An administrator verifies accounts from the admin console; you cannot grant this to yourself.'}
              </p>
            </div>
          </div>
        </SectionCard>
      </div>

      <div style={{ marginTop: '1rem' }}>
        <SectionCard title="Personal information" description="Used for deliveries, pickups and scheme checks.">
          <form onSubmit={save} style={{ display: 'grid', gap: '0.9rem' }}>
            <FormGrid>
              <TextInput
                label="Full name"
                value={form.fullName}
                onChange={(event) => setForm({ ...form, fullName: event.target.value })}
                required
              />
              <TextInput
                label="Mobile number"
                value={form.mobile}
                onChange={(event) => setForm({ ...form, mobile: event.target.value })}
                inputMode="tel"
                required
              />
              <Select
                label="State"
                value={form.state}
                onChange={(event) => setForm({ ...form, state: event.target.value, district: '' })}
                options={STATES}
              />
              <Select
                label="District"
                value={form.district}
                onChange={(event) => setForm({ ...form, district: event.target.value })}
                options={districts}
                placeholder="Select district"
              />
              <TextInput
                label="Village / town"
                value={form.village}
                onChange={(event) => setForm({ ...form, village: event.target.value })}
              />
              <Select
                label="Preferred language"
                value={form.language}
                onChange={(event) => setForm({ ...form, language: event.target.value as LanguageCode })}
                options={LANGUAGES.map((item) => ({ value: item.code, label: item.native }))}
              />
            </FormGrid>
            <TextArea
              label="Address"
              value={form.address}
              onChange={(event) => setForm({ ...form, address: event.target.value })}
              rows={2}
            />
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Button type="submit" loading={saving} icon={<Save size={16} aria-hidden />}>
                Save changes
              </Button>
              <MapLink query={[form.village, form.district, form.state].filter(Boolean).join(', ')} label="Check my location" />
            </div>
          </form>
        </SectionCard>
      </div>

      <div className="gg-grid-panels" style={{ marginTop: '1rem' }}>
        <SectionCard title="Farm summary" icon={<MapPin size={18} aria-hidden />}>
          <dl style={{ margin: 0 }}>
            <KeyValue label="Farm name" value={profile.farmName || 'Not set'} />
            <KeyValue label="Location" value={[profile.farmLocation.village, profile.farmLocation.district, profile.farmLocation.state].filter(Boolean).join(', ') || 'Not set'} />
            <KeyValue label="Size" value={profile.farmSizeAcres != null ? `${profile.farmSizeAcres} acres` : 'Not set'} />
            <KeyValue label="Main crops" value={profile.mainCrops.length ? profile.mainCrops.join(', ') : 'Not set'} />
            <KeyValue label="Irrigation" value={profile.irrigationType || 'Not set'} />
            <KeyValue label="Farming method" value={profile.farmingMethod || 'Not set'} />
          </dl>
        </SectionCard>

        <SectionCard title="Activity">
          <dl style={{ margin: 0 }}>
            <KeyValue label="Products listed" value={products.length} />
            <KeyValue label="Orders received" value={orders.length} />
            <KeyValue label="Orders delivered" value={orders.filter((order) => order.status === 'delivered').length} />
            <KeyValue label="Batches traced" value="See QR Traceability" />
          </dl>
          <div style={{ marginTop: '0.7rem', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <Link className="btn btn-outline btn-sm" to="/app/analytics">
              Open analytics
            </Link>
            <Link className="btn btn-outline btn-sm" to="/app/settings">
              Account settings
            </Link>
          </div>
        </SectionCard>
      </div>

      <div style={{ marginTop: '1rem' }}>
        <InfoNote tone="info" title="What you cannot change">
          Role, farmer ID and verification are set server-side. Bank details are only asked for when a payout is needed.
        </InfoNote>
      </div>
    </>
  )
}
