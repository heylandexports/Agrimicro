import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  Bell,
  BookOpen,
  CheckCircle2,
  CloudSun,
  IndianRupee,
  Landmark,
  LifeBuoy,
  Package,
  Plus,
  ShoppingCart,
  Sprout,
  TrendingUp,
  Trophy,
  Truck,
  Wallet,
} from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { Button, Card, EmptyState, ErrorBlock, LoadingBlock, Progress, SectionCard, StatusPill } from '../../components/ui'
import { StatCard } from '../../components/common'
import { BarsChart, PieBreakdown } from '../../components/common/charts'
import { ProductCard } from '../../components/ProductCard'
import { useAsync } from '../../hooks/useAsync'
import { listDocs, updateDocById } from '../../services/db'
import { buildForecast } from '../../services/demand'
import { deriveAlerts, fetchWeather, geocodePlace } from '../../services/weather'
import { computePoints } from '../../lib/points'
import { availabilityForQuantity } from '../../lib/produce'
import { formatMoney, formatNumber, timeAgo } from '../../lib/format'
import type { AppNotification, Order, PricePrediction, Product, WeatherSnapshot } from '../../types'

interface DashboardData {
  products: Product[]
  orders: Order[]
  notifications: AppNotification[]
  predictions: PricePrediction[]
}

const WEEK = 7 * 86_400_000

function weekLabel(offsetFromNow: number): string {
  const date = new Date(Date.now() - offsetFromNow * WEEK)
  return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
}

export function Dashboard() {
  const { uid, user, profile, t, toast } = useApp()

  const state = useAsync<DashboardData>(async () => {
    if (!uid) return { products: [], orders: [], notifications: [], predictions: [] }
    const [products, orders, notifications, predictions] = await Promise.all([
      listDocs<Product>('products', { where: [['farmerId', '==', uid]] }),
      listDocs<Order>('orders', { where: [['farmerId', '==', uid]] }),
      listDocs<AppNotification>('notifications', { where: [['userId', '==', uid]] }),
      listDocs<PricePrediction>('pricePredictions', { where: [['farmerId', '==', uid]] }),
    ])
    return { products, orders, notifications, predictions }
  }, [uid])

  const weather = useAsync<WeatherSnapshot | null>(async () => {
    const location = profile?.farmLocation
    if (!location?.district) return null
    const place = await geocodePlace(location.village, location.district, location.state, {
      latitude: location.latitude,
      longitude: location.longitude,
    })
    return fetchWeather(place)
  }, [profile?.farmLocation?.district, profile?.farmLocation?.village])

  const products = state.data?.products ?? []
  const orders = state.data?.orders ?? []
  const notifications = state.data?.notifications ?? []
  const predictions = state.data?.predictions ?? []

  const points = useMemo(
    () => computePoints({ products, orders, profile }),
    [orders, products, profile],
  )

  const stats = useMemo(() => {
    const active = orders.filter((order) =>
      ['new', 'pending-confirmation', 'accepted', 'preparing', 'pickup-scheduled', 'in-transit'].includes(order.status),
    )
    const completed = orders.filter((order) => order.status === 'delivered')
    const earnings = completed.reduce((sum, order) => sum + order.goodsAmount, 0)
    const pendingPayment = completed
      .filter((order) => order.paymentStatus !== 'paid')
      .reduce((sum, order) => sum + order.totalAmount, 0)
    const awaitingPickup = orders.filter((order) =>
      ['accepted', 'preparing', 'pickup-scheduled'].includes(order.status),
    )
    return {
      products: products.length,
      active: active.length,
      completed: completed.length,
      earnings,
      pendingPayment,
      awaitingPickup: awaitingPickup.length,
    }
  }, [orders, products.length])

  const weekly = useMemo(() => {
    const rows: Array<{ week: string; earnings: number; orders: number }> = []
    for (let index = 5; index >= 0; index -= 1) {
      const start = Date.now() - (index + 1) * WEEK
      const end = Date.now() - index * WEEK
      const inWindow = orders.filter((order) => order.createdAt >= start && order.createdAt < end)
      const delivered = inWindow.filter((order) => order.status === 'delivered')
      rows.push({
        week: weekLabel(index),
        earnings: delivered.reduce((sum, order) => sum + order.goodsAmount, 0),
        orders: inWindow.length,
      })
    }
    return rows
  }, [orders])

  const popular = useMemo(() => {
    const totals = new Map<string, number>()
    for (const order of orders) {
      if (order.status !== 'delivered') continue
      totals.set(order.productName, (totals.get(order.productName) ?? 0) + order.quantity)
    }
    return Array.from(totals.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 5)
  }, [orders])

  const demandHint = useMemo(() => {
    if (!uid) return null
    const forecast = buildForecast({
      farmerId: uid,
      district: profile?.farmLocation?.district ?? '',
      orders,
      mainCrops: profile?.mainCrops ?? [],
    })
    const top = [...forecast.rows].sort((a, b) => b.growthPct - a.growthPct)[0]
    return top ?? null
  }, [orders, profile?.farmLocation?.district, profile?.mainCrops, uid])

  const alerts = weather.data ? deriveAlerts(weather.data) : []
  const unread = notifications.filter((item) => !item.read)

  /**
   * Stock stepper. Writes the new quantity *and* the availability the quantity
   * implies, then updates local state so the badge changes immediately — no
   * full-dashboard reload on every tap.
   */
  const adjustStock = async (product: Product, delta: number) => {
    const quantityAvailable = Math.max(0, product.quantityAvailable + delta)
    const availability = availabilityForQuantity(quantityAvailable, product.availability)
    try {
      await updateDocById<Product>('products', product.id, {
        quantityAvailable,
        availability,
        updatedAt: Date.now(),
      })
      const current = state.data
      if (current) {
        state.setData({
          ...current,
          products: current.products.map((row) =>
            row.id === product.id ? { ...row, quantityAvailable, availability, updatedAt: Date.now() } : row,
          ),
        })
      }
      toast(
        quantityAvailable === 0
          ? `${product.name} is now out of stock.`
          : `${product.name}: ${formatNumber(quantityAvailable)} ${product.unit} in stock.`,
      )
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not update this stock level.', 'error')
    }
  }

  const quickActions = [
    { to: '/app/products?new=1', label: t('dashboard.addProduct'), icon: Plus },
    { to: '/app/fair-price', label: t('dashboard.checkPrice'), icon: TrendingUp },
    { to: '/app/demand', label: t('dashboard.viewDemand'), icon: Sprout },
    { to: '/app/orders', label: t('dashboard.viewOrders'), icon: ShoppingCart },
    { to: '/app/weather', label: t('nav.weather'), icon: CloudSun },
    { to: '/app/schemes', label: t('nav.schemes'), icon: Landmark },
    { to: '/app/emergency', label: t('nav.emergency'), icon: LifeBuoy },
  ]

  return (
    <>
      {/* ---------------- Dashboard header ---------------- */}
      <header className="gg-hero-card" style={{ marginBottom: '1.4rem' }}>
        <div style={{ flex: '1 1 280px', minWidth: 0 }}>
          <h1 className="gg-hero-title">Dashboard</h1>
          <p
            style={{
              margin: '0.4rem 0 0',
              fontSize: '1.08rem',
              fontWeight: 600,
              color: 'var(--color-ink)',
            }}
          >
            Welcome back, Farmer! <span aria-hidden>👨‍🌾</span>
          </p>
        </div>

        <div className="gg-stat-grid" style={{ flex: '0 1 440px', minWidth: 0 }}>
          <div className="gg-hero-stat">
            <p className="gg-hero-stat-value">
              <Trophy size={17} aria-hidden style={{ color: 'var(--color-points)', verticalAlign: '-2px', marginRight: 4 }} />
              <span style={{ color: 'var(--color-points-ink)' }}>{formatNumber(points.total)}</span>
            </p>
            <p className="gg-hero-stat-label">Points</p>
          </div>
          <div className="gg-hero-stat">
            <p className="gg-hero-stat-value">{formatNumber(stats.products)}</p>
            <p className="gg-hero-stat-label">Products</p>
          </div>
          <div className="gg-hero-stat">
            <p className="gg-hero-stat-value">{formatNumber(orders.length)}</p>
            <p className="gg-hero-stat-label">Orders</p>
          </div>
        </div>
      </header>

      {profile && profile.profileCompletion < 100 ? (
        <Card className="mb-4">
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}>
            <div style={{ flex: '1 1 260px' }}>
              <p style={{ margin: 0, fontWeight: 700 }}>
                {t('dashboard.profileCompletion')} — {profile.profileCompletion}%
              </p>
              <p style={{ margin: '0.15rem 0 0.4rem', fontSize: '0.84rem', color: 'var(--color-muted)' }}>
                Complete your farm details for better advice.
              </p>
              <Progress value={profile.profileCompletion} label="Farm details, crops, irrigation, photo" />
            </div>
            <Link className="btn btn-outline btn-sm" to="/app/farm">
              Complete profile
            </Link>
          </div>
        </Card>
      ) : null}

      <div className="gg-grid-stats" style={{ marginBottom: '1.4rem' }}>
        <StatCard label="Products listed" value={formatNumber(stats.products)} icon={<Package size={18} />} hint="All listings" />
        <StatCard label="Active orders" value={formatNumber(stats.active)} icon={<ShoppingCart size={18} />} tone="blue" hint="New to in transit" />
        <StatCard label="Completed orders" value={formatNumber(stats.completed)} icon={<CheckCircle2 size={18} />} tone="green" hint="Delivered" />
        <StatCard label="Total earnings" value={formatMoney(stats.earnings)} icon={<IndianRupee size={18} />} tone="green" hint="Delivered orders" />
        <StatCard label="Pending payments" value={formatMoney(stats.pendingPayment)} icon={<Wallet size={18} />} tone="amber" hint="Not yet paid" />
        <StatCard label="Awaiting pickup" value={formatNumber(stats.awaitingPickup)} icon={<Truck size={18} />} tone="amber" hint="Preparing or scheduled" />
      </div>

      {/* ---------------- Your Products ---------------- */}
      <section aria-labelledby="your-products-heading" style={{ marginBottom: '1.6rem' }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: '0.75rem',
            marginBottom: '0.9rem',
          }}
        >
          <h2 id="your-products-heading" className="gg-section-title">
            Your Products
          </h2>
          {products.length ? (
            <span className="badge badge-green">{formatNumber(products.length)} listed</span>
          ) : null}
          <span style={{ flex: 1 }} />
          <Link className="btn btn-primary btn-sm" to="/app/products?new=1">
            <Plus size={16} aria-hidden />
            Add Stock
          </Link>
        </div>

        {state.loading ? (
          <LoadingBlock label="Loading your produce…" />
        ) : state.error ? (
          <ErrorBlock message={state.error} onRetry={state.reload} />
        ) : products.length === 0 ? (
          <EmptyState
            title="No produce listed yet"
            body="Add a crop with its quantity and price."
            icon={<Package size={20} />}
            action={
              <Link className="btn btn-primary btn-sm" to="/app/products?new=1">
                <Plus size={16} aria-hidden />
                Add your first product
              </Link>
            }
          />
        ) : (
          <>
            <div className="gg-product-grid">
              {products.slice(0, 6).map((product) => (
                <ProductCard key={product.id} product={product} onAdjust={adjustStock} />
              ))}
            </div>
            {products.length > 6 ? (
              <Link
                to="/app/products"
                style={{ display: 'inline-block', marginTop: '0.85rem', fontWeight: 600, fontSize: '0.9rem' }}
              >
                View all {formatNumber(products.length)} products →
              </Link>
            ) : null}
            <p className="hint" style={{ marginTop: '0.7rem' }}>
              Changes save to your listing straight away.
            </p>
          </>
        )}
      </section>

      {/* ---------------- Supporting panels ---------------- */}
      <div className="gg-grid-panels">
        {/* Weather widget */}
        <SectionCard
          title={t('dashboard.weather')}
          icon={<CloudSun size={18} aria-hidden />}
          actions={
            <Link className="btn btn-outline btn-sm" to="/app/weather">
              Details
            </Link>
          }
        >
          {weather.loading ? (
            <LoadingBlock label="Loading forecast…" />
          ) : weather.error ? (
            <ErrorBlock message={weather.error} onRetry={weather.reload} />
          ) : !weather.data ? (
            <EmptyState
              title="No farm location yet"
              body="Add your village in My Farm."
              action={
                <Link className="btn btn-primary btn-sm" to="/app/farm">
                  Add farm location
                </Link>
              }
            />
          ) : (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                <div>
                  <p style={{ margin: 0, fontSize: '2rem', fontWeight: 700, lineHeight: 1 }}>
                    {Math.round(weather.data.current.temperature)}°C
                  </p>
                  <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: 'var(--color-muted)' }}>
                    {weather.data.current.condition} · {weather.data.placeName}
                  </p>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--color-muted)' }}>
                  <p style={{ margin: 0 }}>Humidity {weather.data.current.humidity}%</p>
                  <p style={{ margin: 0 }}>Wind {Math.round(weather.data.current.windKph)} km/h</p>
                  <p style={{ margin: 0 }}>Rain chance {weather.data.current.rainProbability}%</p>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6, overflowX: 'auto', marginTop: '0.85rem' }}>
                {weather.data.daily.slice(0, 5).map((day) => (
                  <div
                    key={day.date}
                    style={{
                      minWidth: 64,
                      textAlign: 'center',
                      padding: '0.5rem 0.35rem',
                      borderRadius: 10,
                      background: 'var(--color-canvas)',
                      border: '1px solid var(--color-line)',
                    }}
                  >
                    <p style={{ margin: 0, fontSize: '0.72rem', fontWeight: 700 }}>{day.dayLabel}</p>
                    <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', fontWeight: 700 }}>{Math.round(day.tempMax)}°</p>
                    <p style={{ margin: 0, fontSize: '0.7rem', color: 'var(--color-muted)' }}>{Math.round(day.rainProbability)}%</p>
                  </div>
                ))}
              </div>
              {alerts.length ? (
                <div style={{ marginTop: '0.85rem', display: 'grid', gap: 6 }}>
                  {alerts.slice(0, 2).map((alert) => (
                    <p
                      key={alert.id}
                      style={{
                        margin: 0,
                        fontSize: '0.82rem',
                        padding: '0.5rem 0.65rem',
                        borderRadius: 10,
                        background: 'var(--color-warn-bg)',
                        border: '1px solid #fde68a',
                        color: 'var(--color-accent-deep)',
                      }}
                    >
                      <strong>{alert.headline}</strong> — {alert.advice[0]}
                    </p>
                  ))}
                </div>
              ) : null}
              <p className="hint" style={{ marginTop: 8 }}>
                Source: {weather.data.source}. AgriGrow thresholds, not an official warning.
              </p>
            </div>
          )}
        </SectionCard>

        {/* Quick actions */}
        <SectionCard title={t('dashboard.quickActions')} icon={<Sprout size={18} aria-hidden />}>
          <div className="gg-grid-stats" style={{ gap: '0.5rem' }}>
            {quickActions.map((action) => {
              const Icon = action.icon
              return (
                <Link
                  key={action.to}
                  to={action.to}
                  className="btn btn-outline"
                  style={{ justifyContent: 'flex-start', fontSize: '0.86rem' }}
                >
                  <Icon size={17} aria-hidden />
                  {action.label}
                </Link>
              )
            })}
          </div>
        </SectionCard>

        {/* Earnings */}
        <SectionCard
          title="Weekly earnings"
          description="Delivered orders, last 6 weeks."
          icon={<IndianRupee size={18} aria-hidden />}
        >
          {state.loading ? (
            <LoadingBlock />
          ) : (
            <BarsChart
              rows={weekly}
              xKey="week"
              series={[{ key: 'earnings', label: 'Earnings', color: '#0b8034' }]}
              currency
              label="Weekly earnings for the last six weeks"
            />
          )}
        </SectionCard>

        {/* Order trend */}
        <SectionCard title="Order trend" description="Orders per week." icon={<ShoppingCart size={18} aria-hidden />}>
          {state.loading ? (
            <LoadingBlock />
          ) : orders.length === 0 ? (
            <EmptyState title={t('orders.emptyTitle')} body="Orders appear here." />
          ) : (
            <BarsChart
              rows={weekly}
              xKey="week"
              series={[{ key: 'orders', label: 'Orders', color: '#26d153' }]}
              label="Orders received per week for the last six weeks"
            />
          )}
        </SectionCard>

        {/* Popular products */}
        <SectionCard title="Popular products" description="Delivered kg by product." icon={<Package size={18} aria-hidden />}>
          {state.loading ? (
            <LoadingBlock />
          ) : popular.length ? (
            <PieBreakdown rows={popular} label="Share of delivered quantity by product" />
          ) : (
            <EmptyState title="No delivered orders yet" body="Delivered orders show here." />
          )}
        </SectionCard>

        {/* Demand + price insight */}
        <SectionCard title="Market signals" icon={<TrendingUp size={18} aria-hidden />}>
          <div style={{ display: 'grid', gap: '0.75rem' }}>
            {demandHint ? (
              <div style={{ padding: '0.65rem 0.8rem', borderRadius: 10, background: 'var(--color-canvas)', border: '1px solid var(--color-line)' }}>
                <p style={{ margin: 0, fontSize: '0.85rem', fontWeight: 700 }}>
                  {demandHint.crop} → {demandHint.targetMarket}
                </p>
                <p style={{ margin: '0.15rem 0 0', fontSize: '0.8rem', color: 'var(--color-muted)' }}>
                  Expected demand {formatNumber(demandHint.expectedDemandQuintal)} quintals vs{' '}
                  {formatNumber(demandHint.supplyQuintals)} supply · reliability {demandHint.reliability}
                </p>
                <Link to="/app/demand" style={{ fontSize: '0.8rem', fontWeight: 600 }}>
                  Open demand forecast
                </Link>
              </div>
            ) : (
              <p className="hint" style={{ margin: 0 }}>Add crops in My Farm.</p>
            )}

            {predictions.length ? (
              <div style={{ padding: '0.65rem 0.8rem', borderRadius: 10, background: 'var(--color-canvas)', border: '1px solid var(--color-line)' }}>
                <p style={{ margin: 0, fontSize: '0.85rem', fontWeight: 700 }}>
                  Last fair-price check: {predictions[0].crop} at {formatMoney(predictions[0].recommendedPrice)} / {predictions[0].unit}
                </p>
                <p style={{ margin: '0.15rem 0 0', fontSize: '0.8rem', color: 'var(--color-muted)' }}>
                  Range {formatMoney(predictions[0].minPrice)} – {formatMoney(predictions[0].maxPrice)} · {timeAgo(predictions[0].createdAt)}
                </p>
              </div>
            ) : (
              <p className="hint" style={{ margin: 0 }}>
                No price check yet. <Link to="/app/fair-price">Check a price</Link>.
              </p>
            )}
          </div>
        </SectionCard>

        {/* Notifications */}
        <SectionCard
          title="Latest updates"
          description={unread.length ? `${unread.length} unread` : 'All caught up'}
          icon={<Bell size={18} aria-hidden />}
          actions={
            <Link className="btn btn-outline btn-sm" to="/app/notifications">
              View all
            </Link>
          }
        >
          {state.loading ? (
            <LoadingBlock />
          ) : notifications.length === 0 ? (
            <EmptyState title="Nothing yet" body="Order, weather and price updates show here." icon={<Bell size={20} />} />
          ) : (
            <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: '0.5rem' }}>
              {notifications.slice(0, 5).map((item) => (
                <li key={item.id}>
                  <Link
                    to={item.link || '/app/notifications'}
                    style={{
                      display: 'block',
                      textDecoration: 'none',
                      color: 'inherit',
                      padding: '0.5rem 0.6rem',
                      borderRadius: 10,
                      border: '1px solid var(--color-line)',
                      background: item.read ? '#fff' : 'var(--color-mint)',
                    }}
                  >
                    <p style={{ margin: 0, fontSize: '0.86rem', fontWeight: 700 }}>{item.title}</p>
                    <p style={{ margin: '0.1rem 0 0', fontSize: '0.78rem', color: 'var(--color-muted)' }}>{item.body}</p>
                    <p style={{ margin: '0.2rem 0 0', fontSize: '0.7rem', color: 'var(--color-muted)' }}>{timeAgo(item.createdAt)}</p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        {/* Recent orders */}
        <SectionCard
          title="Recent orders"
          icon={<ShoppingCart size={18} aria-hidden />}
          actions={
            <Link className="btn btn-outline btn-sm" to="/app/orders">
              Manage orders
            </Link>
          }
        >
          {state.loading ? (
            <LoadingBlock />
          ) : orders.length === 0 ? (
            <EmptyState
              title={t('orders.emptyTitle')}
              body="Your orders will show here."
              action={
                <Link className="btn btn-primary btn-sm" to="/app/products?new=1">
                  Add your first product
                </Link>
              }
              icon={<Package size={20} />}
            />
          ) : (
            <div style={{ display: 'grid', gap: '0.5rem' }}>
              {orders.slice(0, 4).map((order) => (
                <div
                  key={order.id}
                  style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', padding: '0.5rem 0.6rem', border: '1px solid var(--color-line)', borderRadius: 10 }}
                >
                  <div style={{ flex: '1 1 160px' }}>
                    <p style={{ margin: 0, fontSize: '0.86rem', fontWeight: 700 }}>
                      {order.productName} · {formatNumber(order.quantity)} {order.unit}
                    </p>
                    <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--color-muted)' }}>
                      {order.orderNumber} · {order.buyer.name}
                    </p>
                  </div>
                  <span style={{ fontSize: '0.86rem', fontWeight: 700 }}>{formatMoney(order.totalAmount)}</span>
                  <StatusPill status={order.status} />
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        {/* Learning + schemes */}
        <SectionCard title="Grow your knowledge" icon={<BookOpen size={18} aria-hidden />}>
          <div style={{ display: 'grid', gap: '0.5rem' }}>
            <Link className="btn btn-outline" style={{ justifyContent: 'flex-start' }} to="/app/schemes">
              <Landmark size={17} aria-hidden />
              Government schemes
            </Link>
            <Link className="btn btn-outline" style={{ justifyContent: 'flex-start' }} to="/app/awareness">
              <BookOpen size={17} aria-hidden />
              Awareness hub
            </Link>
            <Link className="btn btn-outline" style={{ justifyContent: 'flex-start' }} to="/app/vouchers">
              <Sprout size={17} aria-hidden />
              Vouchers
            </Link>
            <Link className="btn btn-outline" style={{ justifyContent: 'flex-start' }} to="/app/emergency">
              <LifeBuoy size={17} aria-hidden />
              Emergency help
            </Link>
          </div>
        </SectionCard>
      </div>

      {state.error ? (
        <div style={{ marginTop: '1rem' }}>
          <ErrorBlock message={state.error} onRetry={state.reload} />
        </div>
      ) : null}
      <Button variant="ghost" onClick={() => { state.reload(); weather.reload() }}>
        Refresh dashboard
      </Button>
    </>
  )
}
