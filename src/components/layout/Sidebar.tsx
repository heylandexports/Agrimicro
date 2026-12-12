import { Link, NavLink } from 'react-router-dom'
import {
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  CloudSun,
  Database,
  Download,
  Landmark,
  Leaf,
  LifeBuoy,
  LogOut,
  Package,
  QrCode,
  Settings,
  ShieldCheck,
  ShoppingCart,
  Sparkles,
  Sprout,
  Ticket,
  Tractor,
  TrendingUp,
  Truck,
  Upload,
  User,
  Users,
} from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { useAsync } from '../../hooks/useAsync'
import { dataMode, listDocs } from '../../services/db'
import { computePoints, type PointsSummary } from '../../lib/points'
import { formatNumber } from '../../lib/format'
import type { Order, Product } from '../../types'

interface NavItem {
  to: string
  labelKey: string
  icon: typeof Package
}

/**
 * Order mirrors the reference screenshot: it opens on "Your Products" — the
 * dashboard is reached through the AgriGrow logo — and has no separate
 * "Dashboard" row.
 */
const MAIN_NAV: NavItem[] = [
  { to: '/app/products', labelKey: 'nav.products', icon: Package },
  { to: '/app/orders', labelKey: 'nav.orders', icon: ShoppingCart },
  { to: '/app/export', labelKey: 'nav.export', icon: Download },
  { to: '/app/import', labelKey: 'nav.import', icon: Upload },
  { to: '/app/weather', labelKey: 'nav.weather', icon: CloudSun },
  { to: '/app/vouchers', labelKey: 'nav.vouchers', icon: Ticket },
  { to: '/app/community', labelKey: 'nav.community', icon: Users },
  { to: '/app/disaster', labelKey: 'nav.disaster', icon: Leaf },
  { to: '/app/schemes', labelKey: 'nav.schemes', icon: Landmark },
  { to: '/app/awareness', labelKey: 'nav.awareness', icon: BookOpen },
  { to: '/app/assistant', labelKey: 'nav.assistant', icon: Bot },
  { to: '/app/analytics', labelKey: 'nav.analytics', icon: BarChart3 },
  { to: '/app/settings', labelKey: 'nav.settings', icon: Settings },
]

/** Everything else that still has to be reachable. */
const MORE_NAV: NavItem[] = [
  { to: '/app/farm', labelKey: 'nav.farm', icon: Sprout },
  { to: '/app/fair-price', labelKey: 'nav.fairPrice', icon: TrendingUp },
  { to: '/app/demand', labelKey: 'nav.demand', icon: BarChart3 },
  { to: '/app/logistics', labelKey: 'nav.logistics', icon: Truck },
  { to: '/app/traceability', labelKey: 'nav.traceability', icon: QrCode },
  { to: '/app/emergency', labelKey: 'nav.emergency', icon: LifeBuoy },
  { to: '/app/notifications', labelKey: 'nav.notifications', icon: Bell },
  { to: '/app/profile', labelKey: 'nav.profile', icon: User },
]

export function Sidebar({
  onNavigate,
  onSignOut,
}: {
  onNavigate?: () => void
  onSignOut: () => void
}) {
  const { uid, user, profile, t } = useApp()

  const pointsState = useAsync<PointsSummary>(async () => {
    if (!uid) return computePoints({ products: [], orders: [], profile })
    const [products, orders] = await Promise.all([
      listDocs<Product>('products', { where: [['farmerId', '==', uid]] }),
      listDocs<Order>('orders', { where: [['farmerId', '==', uid]] }),
    ])
    return computePoints({ products, orders, profile })
  }, [uid, profile?.profileCompletion])

  const points = pointsState.data
  const displayName = profile?.fullName || user?.fullName || 'Farmer'
  const initials = displayName
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('')

  return (
    <div className="gg-aside-inner">
      {/* Profile card — first block, as in the reference */}
      <div className="gg-profile-card">
        <span className="gg-avatar" aria-hidden>
          {profile?.photoURL ? (
            <img src={profile.photoURL} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
          ) : (
            initials || 'AG'
          )}
        </span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <p
            style={{
              margin: 0,
              fontWeight: 700,
              fontSize: '0.98rem',
              lineHeight: 1.25,
              color: 'var(--color-ink)',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
            title={displayName}
          >
            {displayName}
          </p>
          <Link
            to="/app/profile"
            onClick={onNavigate}
            style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--color-primary-ink)' }}
          >
            View Profile
          </Link>
        </div>
      </div>

      {/* Brand — also the way back to the dashboard */}
      <Link
        to="/app"
        onClick={onNavigate}
        aria-label="AgriGrow — dashboard"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.6rem',
          textDecoration: 'none',
          color: 'inherit',
          padding: '0.15rem 0.15rem',
        }}
      >
        <span
          aria-hidden
          style={{
            width: 40,
            height: 40,
            borderRadius: 12,
            background: 'linear-gradient(140deg, #26d153 0%, #0b8034 100%)',
            color: '#fff',
            display: 'grid',
            placeItems: 'center',
            flexShrink: 0,
          }}
        >
          <Leaf size={21} />
        </span>
        <span>
          <span
            style={{
              display: 'block',
              fontFamily: 'var(--font-display)',
              fontWeight: 700,
              fontSize: '1.15rem',
              letterSpacing: '-0.02em',
              color: 'var(--color-primary-hover)',
              lineHeight: 1.2,
            }}
          >
            AgriGrow
          </span>
          <span
            style={{
              display: 'block',
              fontSize: '0.68rem',
              fontWeight: 600,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              color: 'var(--color-muted)',
            }}
          >
            Farmer Portal
          </span>
        </span>
      </Link>

      {/* Points card */}
      <div className="gg-points-card">
        <div className="gg-points-row">
          <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--color-muted)' }}>Points</span>
          <span
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: '1.15rem',
              fontWeight: 700,
              color: 'var(--color-primary-ink)',
            }}
          >
            {points ? formatNumber(points.total) : '—'}
          </span>
        </div>

        <div
          className="gg-points-bar"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={points?.progressPct ?? 0}
          aria-label="Progress to the next level"
        >
          <span style={{ width: `${points?.progressPct ?? 0}%` }} />
        </div>

        <p style={{ margin: '0.4rem 0 0', fontSize: '0.74rem', color: 'var(--color-muted)', lineHeight: 1.4 }}>
          {points
            ? `${formatNumber(points.toNextLevel)} points to next level`
            : 'Calculating from your records…'}
        </p>
      </div>

      {/* Navigation */}
      <nav aria-label="Sidebar navigation" style={{ flex: 1 }}>
        {MAIN_NAV.map((item) => (
          <SidebarLink key={item.to} item={item} label={t(item.labelKey)} onNavigate={onNavigate} />
        ))}

        <p className="gg-nav-group-label">More tools</p>
        {MORE_NAV.map((item) => (
          <SidebarLink key={item.to} item={item} label={t(item.labelKey)} onNavigate={onNavigate} />
        ))}

        {user?.role === 'admin' ? (
          <SidebarLink
            item={{ to: '/app/admin', labelKey: 'nav.admin', icon: ShieldCheck }}
            label={t('nav.admin')}
            onNavigate={onNavigate}
          />
        ) : null}

        <button
          type="button"
          onClick={onSignOut}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.6rem',
            width: '100%',
            padding: '0.7rem 0.9rem',
            marginTop: '0.75rem',
            borderRadius: 14,
            border: '1px solid var(--color-line)',
            background: '#fff',
            color: 'var(--color-danger-ink)',
            fontWeight: 600,
            fontSize: '0.92rem',
            cursor: 'pointer',
            minHeight: 48,
          }}
        >
          <LogOut size={18} aria-hidden />
          {t('nav.logout')}
        </button>
      </nav>

      <div
        style={{
          padding: '0.7rem 0.15rem 0',
          borderTop: '1px solid var(--color-line)',
          fontSize: '0.68rem',
          color: 'var(--color-muted)',
          display: 'flex',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <Database size={13} aria-hidden />
        <span>{dataMode === 'demo' ? 'Demo data' : 'Firebase live'}</span>
        <span style={{ flex: 1 }} />
        <Tractor size={13} aria-hidden />
        <Sparkles size={13} aria-hidden />
      </div>
    </div>
  )
}

function SidebarLink({
  item,
  label,
  onNavigate,
}: {
  item: NavItem
  label: string
  onNavigate?: () => void
}) {
  const Icon = item.icon
  return (
    <NavLink
      to={item.to}
      end={item.to === '/app'}
      onClick={onNavigate}
      className={({ isActive }) => (isActive ? 'gg-nav is-active' : 'gg-nav')}
    >
      <Icon size={19} aria-hidden />
      <span className="gg-nav-label">{label}</span>
    </NavLink>
  )
}
