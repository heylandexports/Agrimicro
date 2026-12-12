import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, Mail } from 'lucide-react'
import { Button, TextInput } from '../../components/ui'
import { authService } from '../../services/auth'
import { dataMode } from '../../services/db'
import { AuthLinkRow, AuthShell } from './AuthShell'

export function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter the email address you registered with.')
      return
    }
    setBusy(true)
    try {
      await authService.sendPasswordReset(email)
      setSent(true)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not send the reset email.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="Reset your password"
      subtitle="We send a reset link to your email."
      footer={
        <AuthLinkRow>
          <span style={{ color: 'var(--color-muted)' }}>Remembered it?</span>
          <Link to="/login" style={{ fontWeight: 700 }}>
            Back to sign in
          </Link>
        </AuthLinkRow>
      }
    >
      {sent ? (
        <div
          role="status"
          style={{
            display: 'flex',
            gap: 8,
            alignItems: 'flex-start',
            background: 'var(--color-mint)',
            border: '1px solid #cbe6d0',
            color: '#16612f',
            borderRadius: 12,
            padding: '0.9rem',
            fontSize: '0.9rem',
          }}
        >
          <CheckCircle2 size={19} aria-hidden style={{ flexShrink: 0, marginTop: 1 }} />
          <div style={{ minWidth: 0 }}>
            <p style={{ margin: 0, fontWeight: 800 }}>Reset link requested</p>
            <p style={{ margin: '0.25rem 0 0', overflowWrap: 'anywhere' }}>
              If <strong>{email}</strong> belongs to a registered account, a reset email is on its way. Check the spam
              folder too. The link expires after one hour.
            </p>
            {dataMode === 'demo' ? (
              <p style={{ margin: '0.5rem 0 0', fontSize: '0.8rem' }}>
                Demo mode sends no email — no mail provider is configured. Use the demo sign-in on the login page.
              </p>
            ) : null}
          </div>
        </div>
      ) : (
        <form onSubmit={submit} style={{ display: 'grid', gap: '0.85rem' }} noValidate>
          <TextInput
            label="Registered email address"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            required
          />
          {error ? (
            <p
              role="alert"
              style={{
                display: 'flex',
                gap: 6,
                margin: 0,
                padding: '0.6rem 0.75rem',
                borderRadius: 10,
                background: '#fdf0ef',
                border: '1px solid #f4cfcd',
                color: '#9a201c',
                fontSize: '0.86rem',
              }}
            >
              <AlertTriangle size={16} aria-hidden />
              {error}
            </p>
          ) : null}
          <Button type="submit" loading={busy} block icon={<Mail size={18} aria-hidden />}>
            Send reset link
          </Button>
        </form>
      )}
    </AuthShell>
  )
}
