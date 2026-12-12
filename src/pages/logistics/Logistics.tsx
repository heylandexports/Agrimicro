import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, MapPin, Phone, Plus, Truck, Users } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import {
  Badge,
  Button,
  EmptyState,
  ErrorBlock,
  InfoNote,
  LoadingBlock,
  Modal,
  PageHeader,
  SectionCard,
  Select,
  StatusPill,
  TextInput,
} from '../../components/ui'
import { Callout, FormGrid, KeyValue, MapLink, SourceNote, StatCard } from '../../components/common'
import { useAsync } from '../../hooks/useAsync'
import { createDoc, listDocs, newId, updateDocById } from '../../services/db'
import { addDaysIso, formatDate, formatMoney, formatNumber, todayIso } from '../../lib/format'
import type { Order, TransportAssignment, TransportPartner, Unit } from '../../types'

const TONNES_PER_UNIT: Record<Unit, number> = {
  kg: 0.001,
  quintal: 0.1,
  tonne: 1,
  dozen: 0.002,
  bunch: 0.002,
  piece: 0.002,
  litre: 0.001,
}

const toTonnes = (quantity: number, unit: Unit): number => quantity * (TONNES_PER_UNIT[unit] ?? 0.002)

const STATUS_FLOW: TransportAssignment['status'][] = [
  'requested',
  'assigned',
  'pickup-scheduled',
  'in-transit',
  'delivered',
]

export function Logistics() {
  const { uid, profile, user, toast } = useApp()

  const data = useAsync(async () => {
    if (!uid) return { partners: [], assignments: [], orders: [] as Order[] }
    const [partners, assignments, orders] = await Promise.all([
      listDocs<TransportPartner>('transportPartners', { where: [['verified', '==', true]] }),
      listDocs<TransportAssignment>('transportAssignments', { where: [['farmerId', '==', uid]] }),
      listDocs<Order>('orders', { where: [['farmerId', '==', uid]] }),
    ])
    return { partners, assignments, orders }
  }, [uid])

  const partners = data.data?.partners ?? []
  const assignments = data.data?.assignments ?? []
  const orders = data.data?.orders ?? []

  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([])
  const [partnerId, setPartnerId] = useState('')
  const [destination, setDestination] = useState('Chennai')
  const [distance, setDistance] = useState(340)
  const [pickupDate, setPickupDate] = useState(addDaysIso(2))
  const [pickupVillage, setPickupVillage] = useState(profile?.farmLocation?.village ?? '')

  const readyOrders = useMemo(
    () => orders.filter((order) => ['accepted', 'preparing', 'pickup-scheduled'].includes(order.status)),
    [orders],
  )

  const selectedOrders = readyOrders.filter((order) => selectedOrderIds.includes(order.id))
  const loadTonnes = selectedOrders.reduce((sum, order) => sum + toTonnes(order.quantity, order.unit), 0)
  const partner = partners.find((item) => item.id === partnerId)
  const estimatedCost = partner
    ? Math.round(distance * partner.ratePerKmPerTon * Math.max(loadTonnes, 0.5))
    : 0
  const capacityFit = partner ? loadTonnes <= partner.capacityTons : true

  const sameRouteTrips = useMemo(
    () =>
      assignments.filter(
        (item) =>
          item.destinationCity.toLowerCase() === destination.toLowerCase() &&
          ['requested', 'assigned', 'pickup-scheduled'].includes(item.status),
      ),
    [assignments, destination],
  )

  const create = async () => {
    if (!uid || !partner) {
      toast('Choose a transporter first.', 'error')
      return
    }
    if (selectedOrders.length === 0) {
      toast('Select at least one order to move.', 'error')
      return
    }
    if (!capacityFit) {
      toast(`${partner.vehicleType} can carry ${partner.capacityTons} t — this load is ${loadTonnes.toFixed(2)} t.`, 'error')
      return
    }
    setSaving(true)
    try {
      const now = Date.now()
      const assignment: TransportAssignment = {
        id: newId('trip'),
        farmerId: uid,
        orderIds: selectedOrders.map((order) => order.id),
        partnerId: partner.id,
        partnerName: partner.name,
        vehicleType: partner.vehicleType,
        capacityTons: partner.capacityTons,
        loadUsedTons: Math.round(loadTonnes * 100) / 100,
        pickupVillage: pickupVillage || profile?.farmLocation?.village || '',
        pickupDate,
        destinationCity: destination,
        estimatedDistanceKm: distance,
        estimatedCost,
        sharedWithFarmers: [],
        status: 'requested',
        createdAt: now,
        updatedAt: now,
      }
      await createDoc<TransportAssignment>('transportAssignments', assignment)

      // Point the orders at this trip and move them to pickup-scheduled.
      for (const order of selectedOrders) {
        await updateDocById<Order>('orders', order.id, {
          transportId: assignment.id,
          status: 'pickup-scheduled',
          transportCharge: Math.round(estimatedCost / selectedOrders.length),
          totalAmount: order.goodsAmount + Math.round(estimatedCost / selectedOrders.length),
          updatedAt: now,
          timeline: [
            ...order.timeline,
            {
              status: 'pickup-scheduled',
              at: now,
              note: `${partner.name} (${partner.vehicleType}) booked for ${pickupDate} to ${destination}.`,
              by: user?.fullName ?? 'Farmer',
            },
          ],
        })
      }

      toast('Transport requested. The transporter will confirm pickup.')
      setOpen(false)
      setSelectedOrderIds([])
      data.reload()
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not request transport.', 'error')
    } finally {
      setSaving(false)
    }
  }

  const advance = async (assignment: TransportAssignment) => {
    const index = STATUS_FLOW.indexOf(assignment.status)
    const next = STATUS_FLOW[index + 1]
    if (!next) return
    setBusyId(assignment.id)
    try {
      await updateDocById<TransportAssignment>('transportAssignments', assignment.id, {
        status: next,
        updatedAt: Date.now(),
      })
      const ordersInTrip = orders.filter((order) => assignment.orderIds.includes(order.id))
      for (const order of ordersInTrip) {
        const orderNext = next === 'in-transit' ? 'in-transit' : next === 'delivered' ? 'delivered' : order.status
        if (orderNext === order.status) continue
        await updateDocById<Order>('orders', order.id, {
          status: orderNext,
          updatedAt: Date.now(),
          timeline: [
            ...order.timeline,
            { status: orderNext, at: Date.now(), note: `Trip ${assignment.id} → ${next}.`, by: user?.fullName ?? 'Farmer' },
          ],
        })
      }
      toast(`Trip marked ${next.replace(/-/g, ' ')}.`)
      data.reload()
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not update the trip.', 'error')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <>
      <PageHeader
        title="Smart Logistics"
        subtitle="We do not own vehicles. We group orders on one route with local transporters."
        badge={<Badge tone="green">{partners.length} verified partners</Badge>}
        actions={
          <Button icon={<Plus size={16} aria-hidden />} onClick={() => setOpen(true)} disabled={!readyOrders.length}>
            Book a trip
          </Button>
        }
      />

      <div className="gg-grid-stats" style={{ marginBottom: '1rem' }}>
        <StatCard label="Orders ready to move" value={formatNumber(readyOrders.length)} icon={<Truck size={18} />} tone="blue" />
        <StatCard label="Trips booked" value={formatNumber(assignments.length)} icon={<Check size={18} />} />
        <StatCard
          label="In transit"
          value={formatNumber(assignments.filter((item) => item.status === 'in-transit').length)}
          tone="amber"
        />
        <StatCard
          label="Transport paid to date"
          value={formatMoney(assignments.filter((item) => item.status === 'delivered').reduce((sum, item) => sum + item.estimatedCost, 0))}
          tone="green"
        />
      </div>

      {!readyOrders.length ? (
        <div style={{ marginBottom: '1rem' }}>
          <InfoNote tone="info" title="Nothing to move yet">
            Accept an order first (Orders & Sales), then it becomes available here for pickup coordination.{' '}
            <Link to="/app/orders">Go to orders</Link>
          </InfoNote>
        </div>
      ) : null}

      <div className="gg-grid-panels">
        <SectionCard title="Your trips" description="One trip can carry several orders." icon={<Truck size={18} aria-hidden />}>
          {data.loading ? (
            <LoadingBlock label="Loading transport records…" />
          ) : data.error ? (
            <ErrorBlock message={data.error} onRetry={data.reload} />
          ) : assignments.length === 0 ? (
            <EmptyState
              title="No trips booked"
              body="Pick ready orders, a transporter and a destination."
              icon={<Truck size={20} />}
            />
          ) : (
            <div style={{ display: 'grid', gap: '0.75rem' }}>
              {assignments.map((assignment) => {
                const partnerRow = partners.find((item) => item.id === assignment.partnerId)
                const index = STATUS_FLOW.indexOf(assignment.status)
                const next = STATUS_FLOW[index + 1]
                return (
                  <article key={assignment.id} className="card-flat" style={{ padding: '0.8rem' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                      <div style={{ flex: '1 1 200px' }}>
                        <p style={{ margin: 0, fontWeight: 800, fontSize: '0.92rem' }}>
                          {assignment.pickupVillage} → {assignment.destinationCity}
                        </p>
                        <p style={{ margin: '0.15rem 0 0', fontSize: '0.8rem', color: 'var(--color-muted)' }}>
                          {assignment.partnerName} · {assignment.vehicleType} · pickup {formatDate(assignment.pickupDate)}
                        </p>
                        <p style={{ margin: '0.15rem 0 0', fontSize: '0.8rem', color: 'var(--color-muted)' }}>
                          {assignment.orderIds.length} order(s) · {assignment.loadUsedTons} t of {assignment.capacityTons} t ·{' '}
                          {assignment.estimatedDistanceKm} km
                        </p>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <p style={{ margin: 0, fontWeight: 800 }}>{formatMoney(assignment.estimatedCost)}</p>
                        <StatusPill status={assignment.status} />
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: '0.6rem' }}>
                      {next ? (
                        <Button size="sm" loading={busyId === assignment.id} onClick={() => advance(assignment)}>
                          Mark {next.replace(/-/g, ' ')}
                        </Button>
                      ) : null}
                      {partnerRow ? (
                        <a className="btn btn-outline btn-sm" href={`tel:${partnerRow.phone.replace(/\s/g, '')}`}>
                          <Phone size={14} aria-hidden />
                          Call transporter
                        </a>
                      ) : null}
                      <MapLink
                        query={`${assignment.pickupVillage} to ${assignment.destinationCity}`}
                        label="Route in Maps"
                      />
                    </div>
                  </article>
                )
              })}
            </div>
          )}

          <p className="hint" style={{ marginTop: 8 }}>
            GPS shows only when the transporter publishes it. No live feed here — update progress manually.
          </p>
        </SectionCard>

        <SectionCard title="Registered transporters" description="Verified local partners." icon={<Users size={18} aria-hidden />}>
          {data.loading ? (
            <LoadingBlock />
          ) : partners.length === 0 ? (
            <EmptyState title="No verified partners yet" body="Added by the platform team once verified." />
          ) : (
            <div className="table-wrap">
              <table className="gg">
                <thead>
                  <tr>
                    <th>Partner</th>
                    <th>Vehicle</th>
                    <th>Capacity</th>
                    <th>Rate</th>
                    <th>Rating</th>
                  </tr>
                </thead>
                <tbody>
                  {partners.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <strong>{item.name}</strong>
                        <div style={{ fontSize: '0.75rem', color: 'var(--color-muted)' }}>{item.serviceDistricts.join(', ')}</div>
                      </td>
                      <td>{item.vehicleType}</td>
                      <td>{item.capacityTons} t</td>
                      <td>{formatMoney(item.ratePerKmPerTon)}/km/t</td>
                      <td>{item.rating}★</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>

        <SectionCard title="Shared transport" description="Share one truck instead of paying for a half-empty one." icon={<Users size={18} aria-hidden />}>
          <Callout title="How grouping works" tone="success">
            Pick orders with the same destination and they travel on one trip, with one transport charge. Trips already on
            your route are listed below so neighbours can join before pickup.
          </Callout>
          <div style={{ marginTop: '0.7rem', display: 'grid', gap: 6 }}>
            {sameRouteTrips.length ? (
              sameRouteTrips.map((trip) => (
                <p key={trip.id} style={{ margin: 0, fontSize: '0.84rem' }}>
                  <strong>{trip.pickupVillage}</strong> → {trip.destinationCity} ·{' '}
                  {Math.max(0, trip.capacityTons - trip.loadUsedTons).toFixed(1)} t spare · {formatDate(trip.pickupDate)}
                </p>
              ))
            ) : (
              <p className="hint" style={{ margin: 0 }}>
                No other trips on the <strong>{destination}</strong> route yet. Your own orders selected together are
                still grouped into one trip.
              </p>
            )}
          </div>
          <div style={{ marginTop: '0.8rem' }}>
            <TextInput
              label="Destination city you are checking"
              value={destination}
              onChange={(event) => setDestination(event.target.value)}
              hint="Used for the grouping check and the booking form."
            />
          </div>
        </SectionCard>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Book transport"
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={create} loading={saving}>
              Request this trip
            </Button>
          </>
        }
      >
        <div style={{ display: 'grid', gap: '0.9rem' }}>
          <div>
            <p className="label" style={{ marginBottom: 6 }}>
              Orders to move
            </p>
            {readyOrders.length === 0 ? (
              <p className="hint" style={{ margin: 0 }}>No accepted orders available.</p>
            ) : (
              <div style={{ display: 'grid', gap: 6 }}>
                {readyOrders.map((order) => {
                  const checked = selectedOrderIds.includes(order.id)
                  return (
                    <label
                      key={order.id}
                      style={{
                        display: 'flex',
                        gap: 8,
                        alignItems: 'center',
                        padding: '0.5rem 0.6rem',
                        borderRadius: 10,
                        border: `1px solid ${checked ? 'var(--color-primary-ink)' : 'var(--color-line)'}`,
                        background: checked ? 'var(--color-mint)' : '#fff',
                        cursor: 'pointer',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(event) =>
                          setSelectedOrderIds((current) =>
                            event.target.checked ? [...current, order.id] : current.filter((id) => id !== order.id),
                          )
                        }
                        style={{ width: 20, height: 20, accentColor: '#1b7237' }}
                      />
                      <span style={{ flex: 1, fontSize: '0.86rem' }}>
                        <strong>{order.productName}</strong> · {formatNumber(order.quantity)} {order.unit} · {order.orderNumber}
                        <span style={{ display: 'block', fontSize: '0.75rem', color: 'var(--color-muted)' }}>
                          {order.deliveryAddress || 'Delivery address not captured'}
                        </span>
                      </span>
                    </label>
                  )
                })}
              </div>
            )}
          </div>

          <FormGrid>
            <Select
              label="Transporter"
              value={partnerId}
              onChange={(event) => setPartnerId(event.target.value)}
              options={partners.map((item) => ({
                value: item.id,
                label: `${item.name} — ${item.vehicleType} (${item.capacityTons} t)`,
              }))}
              placeholder="Select a verified transporter"
            />
            <TextInput
              label="Pickup village"
              value={pickupVillage}
              onChange={(event) => setPickupVillage(event.target.value)}
            />
            <TextInput
              label="Pickup date"
              type="date"
              min={todayIso()}
              value={pickupDate}
              onChange={(event) => setPickupDate(event.target.value)}
            />
            <TextInput
              label="Destination city"
              value={destination}
              onChange={(event) => setDestination(event.target.value)}
            />
            <TextInput
              label="Estimated distance (km)"
              type="number"
              min={1}
              value={distance}
              onChange={(event) => setDistance(Number(event.target.value))}
              hint="Actual road distance — the cost depends on it."
            />
          </FormGrid>

          <div style={{ padding: '0.75rem 0.85rem', borderRadius: 10, background: '#f6f9f4', border: '1px solid var(--color-line)' }}>
            <dl style={{ margin: 0 }}>
              <KeyValue label="Load" value={`${loadTonnes.toFixed(2)} t from ${selectedOrders.length} order(s)`} />
              <KeyValue label="Vehicle capacity" value={partner ? `${partner.capacityTons} t` : 'Select a transporter'} />
              <KeyValue
                label="Estimated transport cost"
                value={<strong>{partner ? formatMoney(estimatedCost) : '—'}</strong>}
              />
              <KeyValue
                label="Per order share"
                value={
                  selectedOrders.length && partner
                    ? formatMoney(Math.round(estimatedCost / selectedOrders.length))
                    : '—'
                }
              />
            </dl>
            {!capacityFit ? (
              <p role="alert" style={{ margin: '0.4rem 0 0', fontSize: '0.82rem', color: '#9a201c', fontWeight: 700 }}>
                This load is larger than the vehicle. Split it across two trips or choose a bigger vehicle.
              </p>
            ) : null}
          </div>

          <SourceNote source="Transport cost = distance × partner rate per km per tonne × load tonnes (minimum 0.5 t). Charges are shown to the buyer separately from the produce value." />
        </div>
      </Modal>

      <p style={{ marginTop: '1rem' }}>
        <Link to="/app/orders" style={{ fontWeight: 700 }}>
          <MapPin size={14} aria-hidden /> Back to orders
        </Link>
      </p>
    </>
  )
}
