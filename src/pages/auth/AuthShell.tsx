import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, ShieldCheck, Sprout } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { LANGUAGES } from '../../i18n'
import type { LanguageCode } from '../../types'

/** Shared chrome for sign-in, registration and password reset. */
export function AuthShell({
  title,
  subtitle,
  children,
  footer,
  badge,
}: {
  title: string
  subtitle: string
  children: ReactNode
  footer?: ReactNode
  badge?: string
}) {
  const { language, setLanguage } = useApp()

  return (
    <div className="gg-shell" style={{ gridTemplateColumns: undefined }}>
      {/* Brand panel — hidden on small screens to keep the form above the fold */}
      <aside
        className="hidden lg:flex"
        style={{
          background:
            'radial-gradient(120% 120% at 100% 0%, rgba(101,167,101,0.5) 0%, rgba(20,83,45,0) 55%), linear-gradient(150deg, #0f3e23 0%, #14532d 55%, #1b7237 100%)',
          color: '#eaf7ec',
          padding: '2.5rem',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#fff', textDecoration: 'none' }}>
          <span
            aria-hidden
            style={{
              width: 42,
              height: 42,
              borderRadius: 12,
              background: 'rgba(244,197,66,0.18)',
              color: 'var(--color-accent)',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            <Sprout size={22} />
          </span>
          <span>
            <span style={{ display: 'block', fontWeight: 800, fontSize: '1.15rem', letterSpacing: '-0.02em' }}>
              AgriGrow
            </span>
            <span style={{ display: 'block', fontSize: '0.7rem', letterSpacing: '0.08em', color: '#a9c9b4' }}>
              FARMER PORTAL
            </span>
          </span>
        </Link>

        <div>
          <h2 style={{ fontSize: '1.9rem', lineHeight: 1.15, color: '#fff', maxWidth: 420 }}>
            From farm to family — fair prices, fresh products, empowered farmers.
          </h2>
          <ul style={{ margin: '1.5rem 0 0', padding: 0, listStyle: 'none', display: 'grid', gap: '0.7rem' }}>
            {[
              'AI fair-price guidance on the crop you are holding today',
              'Demand forecasts for nearby cities before you harvest',
              'Direct orders, shared transport and QR traceability',
              'Government schemes you may actually qualify for',
            ].map((point) => (
              <li key={point} style={{ display: 'flex', gap: 8, fontSize: '0.9rem', color: '#d7e9dd' }}>
                <ShieldCheck size={18} style={{ flexShrink: 0, color: 'var(--color-accent)' }} aria-hidden />
                {point}
              </li>
            ))}
          </ul>
        </div>

        <p style={{ fontSize: '0.75rem', color: '#a9c9b4', maxWidth: 380, margin: 0 }}>
          Prices, forecasts and scheme matches are indicative. Confirm at your mandi or the official portal.
        </p>
      </aside>

      {/* Form panel */}
      <main style={{ padding: '1.25rem 1rem 3rem', display: 'flex', flexDirection: 'column' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: '1.5rem' }}>
          <Link
            to="/"
            className="flex items-center gap-2 lg:hidden"
            style={{ textDecoration: 'none', color: 'var(--color-deep)', fontWeight: 800 }}
          >
            <span
              aria-hidden
              style={{
                width: 32,
                height: 32,
                borderRadius: 9,
                background: 'var(--color-deep)',
                color: 'var(--color-accent)',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <Sprout size={18} />
            </span>
            AgriGrow
          </Link>
          <span style={{ flex: 1 }} />
          <label htmlFor="auth-language" className="sr-only" style={{ position: 'absolute', left: -9999 }}>
            Language
          </label>
          <select
            id="auth-language"
            className="select"
            style={{ width: 'auto', minHeight: 42 }}
            value={language}
            onChange={(event) => setLanguage(event.target.value as LanguageCode)}
          >
            {LANGUAGES.map((item) => (
              <option key={item.code} value={item.code}>
                {item.native}
              </option>
            ))}
          </select>
        </div>

        <div style={{ width: '100%', maxWidth: 480, margin: '0 auto' }}>
          {badge ? <p className="badge badge-amber" style={{ marginBottom: 10 }}>{badge}</p> : null}
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800 }}>{title}</h1>
          <p style={{ marginTop: 6, color: 'var(--color-muted)', fontSize: '0.92rem' }}>{subtitle}</p>
          <div style={{ marginTop: '1.25rem' }}>{children}</div>
          {footer ? <div style={{ marginTop: '1.25rem' }}>{footer}</div> : null}
        </div>

        <div style={{ flex: 1 }} />
        <p style={{ textAlign: 'center', fontSize: '0.75rem', color: 'var(--color-muted)', marginTop: '2rem' }}>
          <Link to="/" style={{ fontWeight: 700 }}>
            Back to the AgriGrow home page
          </Link>
        </p>
      </main>
    </div>
  )
}

/** The small "or" divider used between password and demo sign-in. */
export function OrDivider({ label = 'or' }: { label?: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '1rem 0' }}>
      <span style={{ flex: 1, height: 1, background: 'var(--color-line)' }} />
      <span style={{ fontSize: '0.75rem', color: 'var(--color-muted)', fontWeight: 700 }}>{label}</span>
      <span style={{ flex: 1, height: 1, background: 'var(--color-line)' }} />
    </div>
  )
}

export function AuthLinkRow({ children }: { children: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.88rem', marginTop: '0.9rem', flexWrap: 'wrap' }}>
      {children}
      <ArrowRight size={15} aria-hidden />
    </div>
  )
}
