import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AlertTriangle, LogIn } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { Button, TextInput } from '../../components/ui'
import { DEMO_CREDENTIALS } from '../../services/auth'
import { dataMode } from '../../services/db'
import { AuthLinkRow, AuthShell, OrDivider } from './AuthShell'

export function Login() {
  const { signIn, signInAsDemo } = useApp()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/app'

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [demoBusy, setDemoBusy] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.')
      return
    }
    setBusy(true)
    try {
      await signIn(email, password)
      navigate(from, { replace: true })
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Sign-in failed. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="Sign in to your farm account"
      subtitle="Your listings, orders, prices and alerts live here."
      badge={dataMode === 'demo' ? 'Demo mode — no Firebase credentials configured' : undefined}
      footer={
        <>
          <AuthLinkRow>
            <span style={{ color: 'var(--color-muted)' }}>New to AgriGrow?</span>
            <Link to="/register" style={{ fontWeight: 700 }}>
              Create a farmer account
            </Link>
          </AuthLinkRow>
          <p style={{ fontSize: '0.78rem', color: 'var(--color-muted)', marginTop: '1rem' }}>
            Prices, forecasts and scheme matches are indicative. Confirm before you act.
          </p>
        </>
      }
    >
      <form onSubmit={submit} style={{ display: 'grid', gap: '0.85rem' }} noValidate>
        <TextInput
          label="Email address"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
          required
        />
        <TextInput
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          placeholder="Your password"
          required
        />

        {error ? (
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
            {error}
          </p>
        ) : null}

        <Button type="submit" loading={busy} block icon={<LogIn size={18} aria-hidden />}>
          Sign in
        </Button>
      </form>

      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: '0.8rem', flexWrap: 'wrap' }}>
        <Link to="/forgot-password" style={{ fontSize: '0.86rem', fontWeight: 700 }}>
          Forgot password?
        </Link>
        <Link to="/register" style={{ fontSize: '0.86rem', fontWeight: 700 }}>
          Register instead
        </Link>
      </div>

      {dataMode === 'demo' ? (
        <>
          <OrDivider label="or review the demo farm" />
          <Button
            variant="outline"
            block
            loading={demoBusy}
            onClick={async () => {
              setError(null)
              setDemoBusy(true)
              try {
                await signInAsDemo()
                navigate(from, { replace: true })
              } catch (caught) {
                setError(caught instanceof Error ? caught.message : 'Could not open the demo farm.')
              } finally {
                setDemoBusy(false)
              }
            }}
          >
            Open the demo farm (Murugan, Thanjavur)
          </Button>
          <p className="hint" style={{ marginTop: 6 }}>
            Sample data only — listings, orders and alerts are illustrative. Credentials{' '}
            <code>{DEMO_CREDENTIALS.email}</code> / <code>{DEMO_CREDENTIALS.password}</code>.
          </p>
        </>
      ) : null}
    </AuthShell>
  )
}
