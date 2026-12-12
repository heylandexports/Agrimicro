import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { Bell, Bot, LayoutDashboard, Menu, Package, ShoppingCart, Sprout, X } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { dataMode } from '../../services/db'
import { LANGUAGES } from '../../i18n'
import { DataSourceBanner, ToastHost } from '../ui'
import { Sidebar } from './Sidebar'
import { VoiceAssistant } from './VoiceAssistant'
import type { LanguageCode } from '../../types'

const BOTTOM_NAV = [
  { to: '/app', labelKey: 'nav.dashboard', icon: LayoutDashboard, short: 'Home' },
  { to: '/app/products', labelKey: 'nav.products', icon: Package, short: 'Products' },
  { to: '/app/orders', labelKey: 'nav.orders', icon: ShoppingCart, short: 'Orders' },
  { to: '/app/assistant', labelKey: 'nav.assistant', icon: Bot, short: 'AI' },
]

export function AppLayout() {
  const { user, profile, t, signOut, language, setLanguage, unreadNotifications } = useApp()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()

  useEffect(() => {
    setDrawerOpen(false)
  }, [location.pathname])

  const displayName = profile?.fullName || user?.fullName || 'Farmer'
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')

  const handleSignOut = async () => {
    await signOut()
    navigate('/login')
  }

  return (
    <div className="gg-shell">
      <a className="skip-link" href="#main-content">
        Skip to main content
      </a>

      {/* -------- Desktop sidebar -------- */}
      <aside className="gg-aside hidden lg:flex">
        <Sidebar onSignOut={handleSignOut} />
      </aside>

      {/* -------- Main column -------- */}
      <div style={{ minWidth: 0 }}>
        <header
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 30,
            background: 'rgba(255,255,240,0.94)',
            backdropFilter: 'blur(10px)',
            borderBottom: '1px solid var(--color-line)',
            padding: '0.55rem 0.9rem',
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              className="icon-btn lg:hidden"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
            >
              <Menu size={20} />
            </button>
            <Link
              to="/app"
              className="flex items-center gap-2 lg:hidden"
              style={{ textDecoration: 'none', color: 'var(--color-ink)' }}
            >
              <span
                aria-hidden
                style={{
                  width: 32,
                  height: 32,
                  display: 'grid',
                  placeItems: 'center',
                  borderRadius: 10,
                  background: 'linear-gradient(140deg, #26d153 0%, #0b8034 100%)',
                  color: '#fff',
                }}
              >
                <Sprout size={18} />
              </span>
              <span style={{ fontWeight: 700, letterSpacing: '-0.02em', fontFamily: 'var(--font-display)' }}>
                AgriGrow
              </span>
            </Link>

            <div style={{ flex: 1 }} />

            {dataMode === 'demo' ? (
              <span className="badge badge-amber" title="No Firebase project configured — sample data">
                Demo data
              </span>
            ) : (
              <span className="badge badge-green" title="Connected to Cloud Firestore">
                Firestore live
              </span>
            )}

            <label htmlFor="lang-select" className="sr-only" style={{ position: 'absolute', left: -9999 }}>
              Language
            </label>
            <select
              id="lang-select"
              className="select"
              style={{ width: 'auto', minHeight: 40, paddingBlock: 4 }}
              value={language}
              onChange={(event) => setLanguage(event.target.value as LanguageCode)}
            >
              {LANGUAGES.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.native}
                </option>
              ))}
            </select>

            <Link
              to="/app/notifications"
              className="icon-btn"
              aria-label={`Notifications${unreadNotifications ? `, ${unreadNotifications} unread` : ''}`}
              style={{ position: 'relative' }}
            >
              <Bell size={19} />
              {unreadNotifications > 0 ? (
                <span
                  aria-hidden
                  style={{
                    position: 'absolute',
                    top: -4,
                    right: -4,
                    minWidth: 19,
                    height: 19,
                    borderRadius: 999,
                    background: 'var(--color-danger-ink)',
                    color: '#fff',
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    display: 'grid',
                    placeItems: 'center',
                    padding: '0 4px',
                  }}
                >
                  {unreadNotifications}
                </span>
              ) : null}
            </Link>
          </div>
        </header>

        <main id="main-content" className="gg-main">
          <DataSourceBanner />
          <Outlet />
        </main>

        {/* -------- Mobile bottom navigation -------- */}
        <nav
          className="lg:hidden"
          aria-label="Main navigation"
          style={{
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            zIndex: 40,
            background: '#fff',
            borderTop: '1px solid var(--color-line)',
            paddingBottom: 'env(safe-area-inset-bottom)',
            display: 'grid',
            gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
            boxShadow: '0 -8px 24px -22px rgba(16,40,24,0.6)',
          }}
        >
          {BOTTOM_NAV.map((item) => (
            <BottomLink key={item.to} item={item} label={t(item.labelKey)} short={item.short} />
          ))}
          <button
            onClick={() => setDrawerOpen(true)}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 3,
              padding: '0.5rem 0.25rem',
              background: 'none',
              border: 'none',
              color: 'var(--color-ink)',
              fontSize: '0.68rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <Menu size={20} />
            Menu
          </button>
        </nav>
      </div>

      {/* -------- Mobile drawer -------- */}
      <AnimatePresence>
        {drawerOpen ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(12,28,18,0.45)' }}
            onClick={() => setDrawerOpen(false)}
          >
            <motion.div
              initial={{ x: -330 }}
              animate={{ x: 0 }}
              exit={{ x: -330 }}
              transition={{ type: 'tween', duration: 0.22 }}
              role="dialog"
              aria-label="Navigation"
              style={{
                width: 'min(88vw, 310px)',
                height: '100%',
                background: 'var(--color-canvas)',
                display: 'flex',
                flexDirection: 'column',
                overflowY: 'auto',
              }}
              onClick={(event) => event.stopPropagation()}
            >
              <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '0.5rem 0.5rem 0' }}>
                <button
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close navigation menu"
                  className="icon-btn"
                >
                  <X size={18} />
                </button>
              </div>
              <Sidebar onNavigate={() => setDrawerOpen(false)} onSignOut={handleSignOut} />
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <VoiceAssistant />
      <ToastHost />
    </div>
  )
}

function BottomLink({
  item,
  label,
  short,
}: {
  item: { to: string; icon: typeof LayoutDashboard }
  label: string
  short: string
}) {
  const Icon = item.icon
  return (
    <NavLink
      to={item.to}
      end={item.to === '/app'}
      aria-label={label}
      style={({ isActive }) => ({
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 3,
        padding: '0.5rem 0.25rem',
        textDecoration: 'none',
        color: isActive ? 'var(--color-primary-ink)' : '#4b5563',
        fontSize: '0.68rem',
        fontWeight: 700,
      })}
    >
      <Icon size={20} />
      <span style={{ textAlign: 'center', lineHeight: 1.1 }}>{short}</span>
    </NavLink>
  )
}
