import { Link } from 'react-router-dom'
import { Sprout } from 'lucide-react'

export function NotFound() {
  return (
    <div
      style={{
        minHeight: '100dvh',
        display: 'grid',
        placeItems: 'center',
        padding: '1.5rem',
        background: 'var(--color-canvas)',
      }}
    >
      <div className="card" style={{ padding: '1.75rem', maxWidth: 460, textAlign: 'center' }}>
        <span
          aria-hidden
          style={{
            width: 52,
            height: 52,
            borderRadius: 14,
            margin: '0 auto 0.8rem',
            display: 'grid',
            placeItems: 'center',
            background: 'var(--color-mint)',
            color: 'var(--color-primary-ink)',
          }}
        >
          <Sprout size={26} />
        </span>
        <h1 style={{ fontSize: '1.3rem' }}>This page is not here</h1>
        <p style={{ color: 'var(--color-muted)', fontSize: '0.9rem', marginTop: 6 }}>
          The link may be out of date. Your dashboard and listings are unaffected.
        </p>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'center', marginTop: '1rem', flexWrap: 'wrap' }}>
          <Link className="btn btn-primary btn-sm" to="/app">
            Go to dashboard
          </Link>
          <Link className="btn btn-outline btn-sm" to="/">
            AgriGrow home
          </Link>
        </div>
      </div>
    </div>
  )
}
