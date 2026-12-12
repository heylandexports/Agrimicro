import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  Bot,
  CloudSun,
  Landmark,
  LifeBuoy,
  Package,
  QrCode,
  Sprout,
  Ticket,
  TrendingUp,
  Truck,
  Users,
} from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { LANGUAGES } from '../../i18n'
import { dataMode } from '../../services/db'
import type { LanguageCode } from '../../types'

const FEATURES = [
  {
    icon: TrendingUp,
    title: 'AI fair-price guidance',
    body: 'A selling range for your crop, with nearby mandi prices.',
  },
  {
    icon: BarChart3,
    title: 'Demand before you harvest',
    body: 'See what nearby cities may need next week.',
  },
  {
    icon: Package,
    title: 'List produce in minutes',
    body: 'Photo, quantity, price. Done.',
  },
  {
    icon: Truck,
    title: 'Shared transport',
    body: 'Share one truck with neighbours on your route.',
  },
  {
    icon: CloudSun,
    title: 'Weather with farming advice',
    body: 'Seven-day village forecast with crop advice.',
  },
  {
    icon: Landmark,
    title: 'Schemes you may qualify for',
    body: 'Rules matched to your land, crops and category.',
  },
  {
    icon: QrCode,
    title: 'QR traceability',
    body: 'A QR per batch. Buyers see the journey, not your details.',
  },
  {
    icon: Bot,
    title: 'A farming assistant that answers',
    body: 'Ask by voice or text, in English or Tamil.',
  },
]

export function Landing() {
  const { uid, language, setLanguage } = useApp()

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--color-canvas)' }}>
      <a className="skip-link" href="#landing-main">
        Skip to main content
      </a>

      <header
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 20,
          background: 'rgba(248,250,247,0.94)',
          backdropFilter: 'blur(8px)',
          borderBottom: '1px solid var(--color-line)',
        }}
      >
        <div
          style={{
            maxWidth: 1120,
            margin: '0 auto',
            padding: '0.65rem 1rem',
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            rowGap: 8,
            gap: 10,
          }}
        >
          <Link to="/" style={{ display: 'flex', alignItems: 'center', gap: 9, textDecoration: 'none', color: 'var(--color-deep)' }}>
            <span
              aria-hidden
              style={{
                width: 36,
                height: 36,
                borderRadius: 10,
                background: 'var(--color-deep)',
                color: 'var(--color-accent)',
                display: 'grid',
                placeItems: 'center',
              }}
            >
              <Sprout size={20} />
            </span>
            <span>
              <span style={{ display: 'block', fontWeight: 800, letterSpacing: '-0.02em' }}>AgriGrow</span>
              <span style={{ display: 'block', fontSize: '0.62rem', letterSpacing: '0.09em', color: 'var(--color-muted)' }}>
                FARMER PORTAL
              </span>
            </span>
          </Link>

          <span style={{ flex: 1 }} />

          <label htmlFor="landing-language" className="sr-only" style={{ position: 'absolute', left: -9999 }}>
            Language
          </label>
          <select
            id="landing-language"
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

          {uid ? (
            <Link className="btn btn-primary btn-sm" to="/app">
              Go to dashboard
            </Link>
          ) : (
            <>
              <Link className="btn btn-outline btn-sm hidden sm:inline-flex" to="/login">
                Sign in
              </Link>
              <Link className="btn btn-primary btn-sm" to="/register">
                Create account
              </Link>
            </>
          )}
        </div>
      </header>

      <main id="landing-main">
        {/* Hero */}
        <section style={{ padding: '2rem 1rem 1rem' }}>
          <div
            className="hero"
            style={{ maxWidth: 1120, margin: '0 auto', padding: 'clamp(1.5rem, 5vw, 3rem)' }}
          >
            <div className="hero-grain" aria-hidden />
            <div style={{ position: 'relative', maxWidth: 640 }}>
              <p
                className="badge"
                style={{ background: 'rgba(244,197,66,0.22)', color: '#fdf3d0', borderColor: 'transparent' }}
              >
                Built for Indian farmers
              </p>
              <h1 style={{ fontSize: 'clamp(1.75rem, 4.5vw, 2.8rem)', marginTop: '0.6rem', color: '#fff' }}>
                Sell your harvest at a fair price.
              </h1>
              <p style={{ marginTop: '0.9rem', fontSize: '1.02rem', color: '#dcefe2', maxWidth: 560 }}>
                Fair prices, city demand, direct orders, shared transport, weather and schemes — in English and தமிழ்.
              </p>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: '1.4rem' }}>
                <Link className="btn btn-accent" to={uid ? '/app' : '/register'}>
                  {uid ? 'Open my dashboard' : 'Register as a farmer'}
                  <ArrowRight size={17} aria-hidden />
                </Link>
                <Link
                  className="btn"
                  to="/login"
                  style={{ background: 'rgba(255,255,255,0.12)', color: '#fff', borderColor: 'rgba(255,255,255,0.28)' }}
                >
                  {uid ? 'Switch account' : 'I already have an account'}
                </Link>
              </div>

              {dataMode === 'demo' ? (
                <p style={{ marginTop: '1rem', fontSize: '0.78rem', color: '#cbe6d0' }}>
                  Demo build — no Firebase keys, so it opens a sample farm.
                </p>
              ) : null}
            </div>
          </div>
        </section>

        {/* Stats strip */}
        <section style={{ padding: '0.5rem 1rem' }}>
          <div className="gg-grid-tiles" style={{ maxWidth: 1120, margin: '0 auto' }}>
            {[
              { value: '22 modules', label: 'pricing, demand, orders, logistics' },
              { value: '2 languages', label: 'English and Tamil' },
              { value: 'Large targets', label: '48px buttons, readable type' },
              { value: 'Source-shown', label: 'every figure shows its source' },
            ].map((item) => (
              <div key={item.value} className="card" style={{ padding: '0.85rem 1rem' }}>
                <p style={{ margin: 0, fontWeight: 800, fontSize: '1.02rem', color: 'var(--color-deep)' }}>{item.value}</p>
                <p style={{ margin: '0.15rem 0 0', fontSize: '0.8rem', color: 'var(--color-muted)' }}>{item.label}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Features */}
        <section style={{ padding: '2.5rem 1rem 1rem' }}>
          <div style={{ maxWidth: 1120, margin: '0 auto' }}>
            <h2 style={{ fontSize: 'clamp(1.3rem, 3vw, 1.75rem)' }}>What you can do here</h2>
            <p style={{ color: 'var(--color-muted)', marginTop: 6, maxWidth: 700 }}>
              Each module reads and writes your real records, and says when a number is only indicative.
            </p>
            <div className="gg-grid" style={{ marginTop: '1.25rem' }}>
              {FEATURES.map((feature) => {
                const Icon = feature.icon
                return (
                  <article key={feature.title} className="card" style={{ padding: '1rem' }}>
                    <span
                      aria-hidden
                      style={{
                        width: 38,
                        height: 38,
                        borderRadius: 11,
                        background: 'var(--color-mint)',
                        color: 'var(--color-primary-ink)',
                        display: 'grid',
                        placeItems: 'center',
                      }}
                    >
                      <Icon size={19} />
                    </span>
                    <h3 style={{ fontSize: '1rem', marginTop: '0.6rem' }}>{feature.title}</h3>
                    <p style={{ margin: '0.3rem 0 0', fontSize: '0.86rem', color: 'var(--color-muted)' }}>{feature.body}</p>
                  </article>
                )
              })}
            </div>
          </div>
        </section>

        {/* Honesty panel */}
        <section style={{ padding: '2rem 1rem' }}>
          <div
            className="card"
            style={{
              maxWidth: 1120,
              margin: '0 auto',
              padding: 'clamp(1rem, 3vw, 1.75rem)',
              display: 'grid',
              gap: '1rem',
              gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))',
            }}
          >
            <div>
              <h2 style={{ fontSize: '1.15rem' }}>What we do not claim</h2>
              <p style={{ margin: '0.4rem 0 0', fontSize: '0.88rem', color: 'var(--color-muted)' }}>
                The same limits are shown inside the app.
              </p>
            </div>
            <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.86rem', color: 'var(--color-muted)', display: 'grid', gap: 6 }}>
              <li>Prices and demand are model estimates, not live mandi quotes.</li>
              <li>Weather alerts are our thresholds on an open forecast — not an official warning.</li>
              <li>Emergency requests reach the platform team, not a government authority.</li>
              <li>Scheme matching is indicative; the department decides eligibility.</li>
            </ul>
          </div>
        </section>

        <footer style={{ padding: '1rem 1rem 3rem' }}>
          <div
            style={{
              maxWidth: 1120,
              margin: '0 auto',
              display: 'flex',
              flexWrap: 'wrap',
              gap: 10,
              alignItems: 'center',
              fontSize: '0.8rem',
              color: 'var(--color-muted)',
            }}
          >
            <Sprout size={16} aria-hidden />
            <span>AgriGrow – Farmer Portal</span>
            <span style={{ flex: 1 }} />
            <Link to="/login" style={{ fontWeight: 600 }}>
              Sign in
            </Link>
            <Link to="/register" style={{ fontWeight: 600 }}>
              Create account
            </Link>
          </div>
        </footer>
      </main>
    </div>
  )
}
