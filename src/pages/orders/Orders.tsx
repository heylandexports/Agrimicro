import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Clock, Eye, Phone, ShoppingCart, Truck, X } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import {
  Badge,
  Button,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  Modal,
  PageHeader,
  SectionCard,
  StatusPill,
  Tabs,
  TextArea,
} from '../../components/ui'
import { KeyValue, StatCard } from '../../components/common'
import { useAsync } from '../../hooks/useAsync'
import { listDocs, updateDocById } from '../../services/db'
import { formatDate, formatDateTime, formatMoney, formatNumber } from '../../lib/format'
import type { Order, OrderStatus } from '../../types'

type TabId = 'all' | OrderStatus

const TABS: Array<{ id: TabId; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'new', label: 'New' },
  { id: 'pending-confirmation', label: 'To confirm' },
  { id: 'accepted', label: 'Accepted' },
  { id: 'preparing', label: 'Preparing' },
  { id: 'pickup-scheduled', label: 'Pickup set' },
  { id: 'in-transit', label: 'In transit' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'cancelled', label: 'Cancelled' },
]

const NEXT_STEP: Partial<Record<OrderStatus, { next: OrderStatus; label: string }>> = {
  new: { next: 'accepted', label: 'Accept order' },
  'pending-confirmation': { next: 'accepted', label: 'Confirm order' },
  accepted: { next: 'preparing', label: 'Start preparing' },
  preparing: { next: 'pickup-scheduled', label: 'Request pickup' },
  'pickup-scheduled': { next: 'in-transit', label: 'Mark picked up' },
  'in-transit': { next: 'delivered', label: 'Confirm handover' },
}

export function Orders() {
  const { uid, user, toast } = useApp()
  const [tab, setTab] = useState<TabId>('all')
  const [detail, setDetail] = useState<Order | null>(null)
  const [rejectTarget, setRejectTarget] = useState<Order | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)

  const state = useAsync<Order[]>(async () => {
    if (!uid) return []
    return listDocs<Order>('orders', { where: [['farmerId', '==', uid]], orderBy: [['createdAt', 'desc']] })
  }, [uid])

  const orders = state.data ?? []

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: orders.length }
    for (const order of orders) map[order.status] = (map[order.status] ?? 0) + 1
    return map
  }, [orders])

  const filtered = tab === 'all' ? orders : orders.filter((order) => order.status === tab)

  const stats = useMemo(() => {
    const delivered = orders.filter((order) => order.status === 'delivered')
    return {
      newOrders: orders.filter((order) => order.status === 'new' || order.status === 'pending-confirmation').length,
      inProgress: orders.filter((order) =>
        ['accepted', 'preparing', 'pickup-scheduled', 'in-transit'].includes(order.status),
      ).length,
      delivered: delivered.length,
      revenue: delivered.reduce((sum, order) => sum + order.goodsAmount, 0),
      unpaid: delivered
        .filter((order) => order.paymentStatus !== 'paid')
        .reduce((sum, order) => sum + order.totalAmount, 0),
    }
  }, [orders])

  const applyStatus = async (order: Order, status: OrderStatus, note?: string) => {
    setBusyId(order.id)
    try {
      const timeline = [
        ...order.timeline,
        {
          status,
          at: Date.now(),
          note: note ?? '',
          by: user?.fullName ?? 'Farmer',
        },
      ]
      await updateDocById<Order>('orders', order.id, {
        status,
        timeline,
        updatedAt: Date.now(),
        ...(status === 'cancelled' ? { cancelReason: note ?? 'Cancelled by farmer' } : {}),
      })
      toast(`Order ${order.orderNumber} → ${status.replace(/-/g, ' ')}.`)
      setDetail((current) => (current && current.id === order.id ? { ...current, status, timeline } : current))
      state.reload()
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not update this order.', 'error')
    } finally {
      setBusyId(null)
    }
  }

  const reject = async () => {
    if (!rejectTarget) return
    if (rejectReason.trim().length < 5) {
      toast('Please give the buyer a short reason (at least 5 characters).', 'error')
      return
    }
    await applyStatus(rejectTarget, 'cancelled', rejectReason.trim())
    setRejectTarget(null)
    setRejectReason('')
  }

  return (
    <>
      <PageHeader
        title="Orders & Sales"
        subtitle="Accept, prepare and hand over orders."
        actions={
          <Link className="btn btn-outline btn-sm" to="/app/logistics">
            <Truck size={16} aria-hidden />
            Arrange transport
          </Link>
        }
      />

      <div className="gg-grid-stats" style={{ marginBottom: '1rem' }}>
        <StatCard label="New / to confirm" value={formatNumber(stats.newOrders)} icon={<ShoppingCart size={18} />} tone="blue" />
        <StatCard label="In progress" value={formatNumber(stats.inProgress)} icon={<Truck size={18} />} tone="amber" />
        <StatCard label="Delivered" value={formatNumber(stats.delivered)} icon={<Check size={18} />} tone="green" />
        <StatCard label="Goods value delivered" value={formatMoney(stats.revenue)} tone="green" />
        <StatCard label="Awaiting settlement" value={formatMoney(stats.unpaid)} tone="amber" hint="Delivered but not marked paid" />
      </div>

      <SectionCard title="Order queue" icon={<ShoppingCart size={18} aria-hidden />}>
        <div style={{ marginBottom: '0.9rem', overflowX: 'auto' }}>
          <Tabs<TabId>
            active={tab}
            onChange={setTab}
            tabs={TABS.map((item) => ({ ...item, count: counts[item.id] ?? 0 }))}
          />
        </div>

        {state.loading ? (
          <LoadingBlock label="Loading your orders…" />
        ) : state.error ? (
          <ErrorBlock message={state.error} onRetry={state.reload} />
        ) : filtered.length === 0 ? (
          <EmptyState
            title={orders.length ? 'No orders in this stage' : 'No orders yet'}
            body={
              orders.length
                ? 'Switch tab to see orders at another stage.'
                : 'When a buyer orders one of your listings, it appears here for you to accept.'
            }
            icon={<ShoppingCart size={20} />}
            action={
              !orders.length ? (
                <Link className="btn btn-primary btn-sm" to="/app/products?new=1">
                  Add a product
                </Link>
              ) : null
            }
          />
        ) : (
          <div style={{ display: 'grid', gap: '0.75rem' }}>
            {filtered.map((order) => {
              const step = NEXT_STEP[order.status]
              return (
                <article key={order.id} className="card-flat" style={{ padding: '0.85rem' }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                    <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                        <h3 style={{ margin: 0, fontSize: '0.98rem' }}>
                          {order.productName} · {formatNumber(order.quantity)} {order.unit}
                        </h3>
                        <StatusPill status={order.status} />
                        <Badge tone={order.paymentStatus === 'paid' ? 'green' : order.paymentStatus === 'pending' ? 'amber' : 'blue'}>
                          Payment: {order.paymentStatus.replace(/-/g, ' ')}
                        </Badge>
                      </div>
                      <p style={{ margin: '0.25rem 0 0', fontSize: '0.8rem', color: 'var(--color-muted)' }}>
                        {order.orderNumber} · {order.buyer.name} ({order.buyer.type}) · placed {formatDate(order.createdAt)}
                      </p>
                      <p style={{ margin: '0.2rem 0 0', fontSize: '0.86rem' }}>
                        {formatNumber(order.quantity)} {order.unit} @ {formatMoney(order.pricePerUnit)} ={' '}
                        <strong>{formatMoney(order.goodsAmount)}</strong>
                        {order.transportCharge ? ` + ${formatMoney(order.transportCharge)} transport` : ''}
                      </p>
                    </div>

                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <Button size="sm" variant="outline" icon={<Eye size={15} aria-hidden />} onClick={() => setDetail(order)}>
                        Details
                      </Button>
                      {step ? (
                        <Button
                          size="sm"
                          loading={busyId === order.id}
                          icon={<Check size={15} aria-hidden />}
                          onClick={() => applyStatus(order, step.next)}
                        >
                          {step.label}
                        </Button>
                      ) : null}
                      {['new', 'pending-confirmation', 'accepted'].includes(order.status) ? (
                        <Button
                          size="sm"
                          variant="danger"
                          icon={<X size={15} aria-hidden />}
                          onClick={() => {
                            setRejectTarget(order)
                            setRejectReason('')
                          }}
                        >
                          Reject
                        </Button>
                      ) : null}
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </SectionCard>

      {/* Order detail */}
      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? `Order ${detail.orderNumber}` : 'Order'}
        size="lg"
        footer={
          detail && NEXT_STEP[detail.status] ? (
            <>
              <Button variant="outline" onClick={() => setDetail(null)}>
                Close
              </Button>
              <Button
                loading={busyId === detail.id}
                onClick={() => detail && applyStatus(detail, NEXT_STEP[detail.status]!.next)}
              >
                {NEXT_STEP[detail.status]!.label}
              </Button>
            </>
          ) : (
            <Button variant="outline" onClick={() => setDetail(null)}>
              Close
            </Button>
          )
        }
      >
        {detail ? (
          <div style={{ display: 'grid', gap: '0.9rem' }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <StatusPill status={detail.status} />
              <Badge tone={detail.paymentStatus === 'paid' ? 'green' : 'amber'}>Payment: {detail.paymentStatus}</Badge>
              {detail.batchId ? <Badge tone="blue">Batch {detail.batchId}</Badge> : null}
            </div>

            <div style={{ display: 'grid', gap: '0.4rem' }}>
              <dl style={{ margin: 0 }}>
                <KeyValue label="Product" value={`${detail.productName}${detail.batchId ? '' : ''}`} />
                <KeyValue label="Quantity" value={`${formatNumber(detail.quantity)} ${detail.unit}`} />
                <KeyValue label="Price per unit" value={formatMoney(detail.pricePerUnit)} />
                <KeyValue label="Goods amount" value={formatMoney(detail.goodsAmount)} />
                <KeyValue label="Transport charge" value={formatMoney(detail.transportCharge)} />
                <KeyValue label="Total payable" value={<strong>{formatMoney(detail.totalAmount)}</strong>} />
                <KeyValue label="Buyer" value={`${detail.buyer.name} · ${detail.buyer.type}`} />
                {detail.buyer.mobile ? <KeyValue label="Buyer contact" value={detail.buyer.mobile} /> : null}
                <KeyValue label="Delivery address" value={detail.deliveryAddress || '—'} />
                <KeyValue label="Placed" value={formatDateTime(detail.createdAt)} />
                {detail.transportId ? <KeyValue label="Transport assignment" value={detail.transportId} /> : null}
                {detail.cancelReason ? <KeyValue label="Cancel reason" value={detail.cancelReason} /> : null}
              </dl>
            </div>

            {detail.transportId ? (
              <Link className="btn btn-outline btn-sm" to="/app/logistics" style={{ justifySelf: 'start' }}>
                <Truck size={15} aria-hidden />
                View this trip in Smart Logistics
              </Link>
            ) : null}

            {detail.buyer.mobile ? (
              <a className="btn btn-outline btn-sm" href={`tel:${detail.buyer.mobile.replace(/\s/g, '')}`} style={{ justifySelf: 'start' }}>
                <Phone size={15} aria-hidden />
                Call buyer
              </a>
            ) : null}

            <div>
              <p style={{ margin: '0 0 0.35rem', fontWeight: 800, fontSize: '0.9rem', display: 'flex', gap: 6, alignItems: 'center' }}>
                <Clock size={16} aria-hidden />
                Order timeline
              </p>
              <ol style={{ margin: 0, paddingLeft: '1.1rem', display: 'grid', gap: 6 }}>
                {detail.timeline.map((entry, index) => (
                  <li key={`${entry.at}_${index}`} style={{ fontSize: '0.84rem' }}>
                    <strong style={{ textTransform: 'capitalize' }}>{entry.status.replace(/-/g, ' ')}</strong> ·{' '}
                    {formatDateTime(entry.at)} · {entry.by}
                    {entry.note ? <span style={{ color: 'var(--color-muted)' }}> — {entry.note}</span> : null}
                  </li>
                ))}
              </ol>
            </div>

            <p className="hint" style={{ margin: 0 }}>
              Payment status is read-only — it is set by the payment verification function.
            </p>
          </div>
        ) : null}
      </Modal>

      {/* Reject modal */}
      <Modal
        open={Boolean(rejectTarget)}
        onClose={() => setRejectTarget(null)}
        title="Reject this order"
        footer={
          <>
            <Button variant="outline" onClick={() => setRejectTarget(null)}>
              Keep order
            </Button>
            <Button variant="danger" onClick={reject}>
              Reject order
            </Button>
          </>
        }
      >
        <p style={{ marginTop: 0, fontSize: '0.9rem', color: 'var(--color-muted)' }}>
          The buyer sees your reason. Reject only what you cannot supply.
        </p>
        <TextArea
          label="Reason for rejection"
          value={rejectReason}
          onChange={(event) => setRejectReason(event.target.value)}
          rows={3}
          placeholder="e.g. Crop damaged by rain overnight; only 40 kg of the grade ordered is left."
          required
        />
      </Modal>
    </>
  )
}
