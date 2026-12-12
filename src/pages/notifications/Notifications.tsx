import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  AlertTriangle,
  BarChart3,
  Bell,
  BellRing,
  CloudSun,
  Landmark,
  LifeBuoy,
  ShoppingCart,
  Ticket,
  TrendingUp,
  Truck,
  Users,
  Wallet,
} from 'lucide-react'
import { useApp } from '../../context/AppContext'
import {
  Badge,
  Button,
  EmptyState,
  ErrorBlock,
  InfoNote,
  LoadingBlock,
  PageHeader,
  SectionCard,
  Tabs,
} from '../../components/ui'
import { useAsync } from '../../hooks/useAsync'
import { listDocs, updateDocById } from '../../services/db'
import { enableBrowserPush } from '../../services/notifications'
import { formatDateTime, timeAgo } from '../../lib/format'
import type { AppNotification, NotificationType } from '../../types'

type TabId = 'all' | 'unread'

const TYPE_ICON: Record<NotificationType, typeof Bell> = {
  order: ShoppingCart,
  payment: Wallet,
  pickup: Truck,
  delivery: Truck,
  price: TrendingUp,
  demand: BarChart3,
  weather: CloudSun,
  disaster: AlertTriangle,
  emergency: LifeBuoy,
  scheme: Landmark,
  voucher: Ticket,
  community: Users,
  system: Bell,
}

const FILTERS: Array<{ id: string; label: string }> = [
  { id: '', label: 'All types' },
  { id: 'order', label: 'Orders' },
  { id: 'payment', label: 'Payments' },
  { id: 'price', label: 'Prices' },
  { id: 'demand', label: 'Demand' },
  { id: 'weather', label: 'Weather' },
  { id: 'disaster', label: 'Disaster' },
  { id: 'emergency', label: 'Emergency' },
  { id: 'scheme', label: 'Schemes' },
  { id: 'voucher', label: 'Vouchers' },
  { id: 'community', label: 'Community' },
  { id: 'system', label: 'System' },
]

export function Notifications() {
  const { uid, toast, setUnreadNotifications } = useApp()
  const navigate = useNavigate()
  const [tab, setTab] = useState<TabId>('all')
  const [type, setType] = useState('')
  const [pushBusy, setPushBusy] = useState(false)

  const state = useAsync<AppNotification[]>(async () => {
    if (!uid) return []
    return listDocs<AppNotification>('notifications', {
      where: [['userId', '==', uid]],
      orderBy: [['createdAt', 'desc']],
    })
  }, [uid])

  const rows = state.data ?? []
  const unreadCount = rows.filter((row) => !row.read).length

  const visible = useMemo(() => {
    let out = rows
    if (tab === 'unread') out = out.filter((row) => !row.read)
    if (type) out = out.filter((row) => row.type === type)
    return out
  }, [rows, tab, type])

  const markRead = async (row: AppNotification) => {
    if (row.read) return
    try {
      await updateDocById<AppNotification>('notifications', row.id, { read: true })
      setUnreadNotifications(Math.max(0, unreadCount - 1))
      state.reload()
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not mark this as read.', 'error')
    }
  }

  const markAll = async () => {
    try {
      for (const row of rows.filter((item) => !item.read)) {
        await updateDocById<AppNotification>('notifications', row.id, { read: true })
      }
      setUnreadNotifications(0)
      toast('All notifications marked read.')
      state.reload()
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not update notifications.', 'error')
    }
  }

  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle="Order, price, weather and scheme updates for your account."
        badge={<Badge tone={unreadCount ? 'red' : 'green'}>{unreadCount} unread</Badge>}
        actions={
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <Button variant="outline" size="sm" onClick={markAll} disabled={!unreadCount}>
              Mark all read
            </Button>
            <Button
              size="sm"
              icon={<BellRing size={15} aria-hidden />}
              loading={pushBusy}
              onClick={async () => {
                if (!uid) return
                setPushBusy(true)
                const result = await enableBrowserPush(uid)
                setPushBusy(false)
                toast(result.message, result.ok ? 'success' : 'error')
              }}
            >
              Enable push
            </Button>
          </div>
        }
      />

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: '1rem' }}>
        <Tabs<TabId>
          active={tab}
          onChange={setTab}
          tabs={[
            { id: 'all', label: 'All', count: rows.length },
            { id: 'unread', label: 'Unread', count: unreadCount },
          ]}
        />
        <span style={{ flex: 1 }} />
        <label htmlFor="notification-type" className="sr-only" style={{ position: 'absolute', left: -9999 }}>
          Filter by type
        </label>
        <select
          id="notification-type"
          className="select"
          style={{ width: 'auto', minHeight: 44 }}
          value={type}
          onChange={(event) => setType(event.target.value)}
        >
          {FILTERS.map((filter) => (
            <option key={filter.id} value={filter.id}>
              {filter.label}
            </option>
          ))}
        </select>
      </div>

      <SectionCard title="Your notifications" icon={<Bell size={18} aria-hidden />}>
        {state.loading ? (
          <LoadingBlock label="Loading notifications…" />
        ) : state.error ? (
          <ErrorBlock message={state.error} onRetry={state.reload} />
        ) : visible.length === 0 ? (
          <EmptyState
            title={rows.length ? 'Nothing in this filter' : 'No notifications yet'}
            body={
              rows.length
                ? 'Try “All” or a different type.'
                : 'Order confirmations, weather alerts, price updates and scheme announcements land here.'
            }
            icon={<Bell size={20} />}
          />
        ) : (
          <ul style={{ margin: 0, padding: 0, listStyle: 'none', display: 'grid', gap: '0.55rem' }}>
            {visible.map((row) => {
              const Icon = TYPE_ICON[row.type] ?? Bell
              return (
                <li
                  key={row.id}
                  style={{
                    border: '1px solid var(--color-line)',
                    borderLeft: `4px solid ${row.read ? '#dfe7db' : 'var(--color-primary-ink)'}`,
                    background: row.read ? '#fff' : 'var(--color-mint)',
                    borderRadius: 10,
                    padding: '0.65rem 0.75rem',
                    display: 'flex',
                    gap: '0.65rem',
                    alignItems: 'flex-start',
                    flexWrap: 'wrap',
                  }}
                >
                  <span
                    aria-hidden
                    style={{
                      width: 34,
                      height: 34,
                      borderRadius: 10,
                      display: 'grid',
                      placeItems: 'center',
                      background: row.read ? '#f2f4f1' : '#fff',
                      color: 'var(--color-primary-ink)',
                      flexShrink: 0,
                    }}
                  >
                    <Icon size={17} />
                  </span>
                  <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                    <p style={{ margin: 0, fontWeight: 800, fontSize: '0.9rem' }}>{row.title}</p>
                    <p style={{ margin: '0.15rem 0 0', fontSize: '0.85rem', color: 'var(--color-muted)' }}>{row.body}</p>
                    <p style={{ margin: '0.2rem 0 0', fontSize: '0.72rem', color: 'var(--color-muted)' }}>
                      {formatDateTime(row.createdAt)} · {timeAgo(row.createdAt)} · {row.type}
                    </p>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {row.link ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          void markRead(row)
                          navigate(row.link!)
                        }}
                      >
                        Open
                      </Button>
                    ) : null}
                    {!row.read ? (
                      <Button size="sm" variant="ghost" onClick={() => void markRead(row)}>
                        Mark read
                      </Button>
                    ) : null}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </SectionCard>

      <div style={{ marginTop: '1rem' }}>
        <InfoNote tone="info" title="Delivery channels">
          In-app always works. Push needs permission and a Firebase key; email and SMS need a provider. Choose categories
          in <Link to="/app/settings">Settings → Notification preferences</Link>.
        </InfoNote>
      </div>
    </>
  )
}
