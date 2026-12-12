import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, UserPlus } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { Button, Select, TextArea, TextInput } from '../../components/ui'
import { AuthLinkRow, AuthShell } from './AuthShell'
import { DISTRICTS, STATES } from '../../data/geo'
import { dataMode } from '../../services/db'
import { LANGUAGES } from '../../i18n'
import type { LanguageCode } from '../../types'

interface FormState {
  fullName: string
  mobile: string
  email: string
  password: string
  confirmPassword: string
  state: string
  district: string
  village: string
  address: string
  language: LanguageCode
}

const EMPTY: FormState = {
  fullName: '',
  mobile: '',
  email: '',
  password: '',
  confirmPassword: '',
  state: 'Tamil Nadu',
  district: '',
  village: '',
  address: '',
  language: 'en',
}

export function Register() {
  const { signUp, language } = useApp()
  const navigate = useNavigate()
  const [form, setForm] = useState<FormState>({ ...EMPTY, language })
  const [errors, setErrors] = useState<Partial<Record<keyof FormState, string>>>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const districts = useMemo(() => DISTRICTS[form.state] ?? [], [form.state])

  const update = (key: keyof FormState, value: string) => {
    setForm((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({ ...current, [key]: undefined }))
  }

  const validate = (): boolean => {
    const next: Partial<Record<keyof FormState, string>> = {}
    if (form.fullName.trim().length < 3) next.fullName = 'Please enter your full name as on your records.'
    const digits = form.mobile.replace(/\D/g, '')
    if (digits.length < 10) next.mobile = 'Enter a 10-digit Indian mobile number.'
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) next.email = 'Enter a valid email address.'
    if (form.password.length < 8) next.password = 'Use at least 8 characters.'
    if (form.password !== form.confirmPassword) next.confirmPassword = 'The two passwords do not match.'
    if (!form.state) next.state = 'Select your state.'
    if (!form.district) next.district = 'Select your district.'
    if (!form.village.trim()) next.village = 'Enter your village or town.'
    if (!form.address.trim()) next.address = 'Enter your address so deliveries can find you.'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setSubmitError(null)
    if (!validate()) return
    setBusy(true)
    try {
      await signUp({
        fullName: form.fullName.trim(),
        mobile: form.mobile.trim(),
        email: form.email.trim(),
        password: form.password,
        state: form.state,
        district: form.district,
        village: form.village.trim(),
        address: form.address.trim(),
        language: form.language,
      })
      navigate('/app/farm?welcome=1', { replace: true })
    } catch (caught) {
      setSubmitError(caught instanceof Error ? caught.message : 'Registration failed. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="Create your farmer account"
      subtitle="Only the first section is required. Add farm details later."
      badge={dataMode === 'demo' ? 'Demo mode — accounts are stored in this browser only' : undefined}
      footer={
        <AuthLinkRow>
          <span style={{ color: 'var(--color-muted)' }}>Already registered?</span>
          <Link to="/login" style={{ fontWeight: 700 }}>
            Sign in instead
          </Link>
        </AuthLinkRow>
      }
    >
      <form onSubmit={submit} style={{ display: 'grid', gap: '1.25rem' }} noValidate>
        <section style={{ display: 'grid', gap: '0.85rem' }}>
          <h2 style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--color-deep)' }}>Your details</h2>
          <TextInput
            label="Full name"
            value={form.fullName}
            onChange={(event) => update('fullName', event.target.value)}
            error={errors.fullName}
            autoComplete="name"
            required
          />
          <TextInput
            label="Mobile number"
            value={form.mobile}
            onChange={(event) => update('mobile', event.target.value)}
            error={errors.mobile}
            inputMode="tel"
            placeholder="98765 43210"
            hint="For order updates and OTP."
            autoComplete="tel"
            required
          />
          <TextInput
            label="Email address"
            type="email"
            value={form.email}
            onChange={(event) => update('email', event.target.value)}
            error={errors.email}
            autoComplete="email"
            required
          />
          <div style={{ display: 'grid', gap: '0.85rem', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))' }}>
            <TextInput
              label="Password"
              type="password"
              value={form.password}
              onChange={(event) => update('password', event.target.value)}
              error={errors.password}
              hint="At least 8 characters."
              autoComplete="new-password"
              required
            />
            <TextInput
              label="Confirm password"
              type="password"
              value={form.confirmPassword}
              onChange={(event) => update('confirmPassword', event.target.value)}
              error={errors.confirmPassword}
              autoComplete="new-password"
              required
            />
          </div>
        </section>

        <section style={{ display: 'grid', gap: '0.85rem' }}>
          <h2 style={{ fontSize: '0.95rem', fontWeight: 800, color: 'var(--color-deep)' }}>Where is your farm?</h2>
          <div style={{ display: 'grid', gap: '0.85rem', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))' }}>
            <Select
              label="State"
              value={form.state}
              onChange={(event) => {
                update('state', event.target.value)
                update('district', '')
              }}
              options={STATES}
              error={errors.state}
              required
            />
            <Select
              label="District"
              value={form.district}
              onChange={(event) => update('district', event.target.value)}
              options={districts}
              placeholder={districts.length ? 'Select district' : 'Select a state first'}
              error={errors.district}
              disabled={!districts.length}
              required
            />
          </div>
          <TextInput
            label="Village / town"
            value={form.village}
            onChange={(event) => update('village', event.target.value)}
            error={errors.village}
            required
          />
          <TextArea
            label="Address"
            value={form.address}
            onChange={(event) => update('address', event.target.value)}
            error={errors.address}
            rows={2}
            hint="For pickup coordination."
            required
          />
          <Select
            label="Preferred language"
            value={form.language}
            onChange={(event) => update('language', event.target.value)}
            options={LANGUAGES.map((item) => ({ value: item.code, label: item.native }))}
          />
        </section>

        {submitError ? (
          <p
            role="alert"
            style={{
              display: 'flex',
              gap: 6,
              alignItems: 'flex-start',
              margin: 0,
              padding: '0.6rem 0.75rem',
              borderRadius: 10,
              background: '#fdf0ef',
              border: '1px solid #f4cfcd',
              color: '#9a201c',
              fontSize: '0.86rem',
            }}
          >
            <AlertTriangle size={16} aria-hidden style={{ marginTop: 2, flexShrink: 0 }} />
            {submitError}
          </p>
        ) : null}

        <Button type="submit" loading={busy} block icon={<UserPlus size={18} aria-hidden />}>
          Create my account
        </Button>

        <p style={{ display: 'flex', gap: 6, margin: 0, fontSize: '0.78rem', color: 'var(--color-muted)' }}>
          <CheckCircle2 size={15} aria-hidden style={{ flexShrink: 0, marginTop: 2 }} />
          You can only create your own account. Admin roles are set server-side.
        </p>
      </form>
    </AuthShell>
  )
}
