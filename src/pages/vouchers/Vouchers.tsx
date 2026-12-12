import { useMemo, useState } from 'react'
import { CheckCircle2, Copy, Gift, Ticket } from 'lucide-react'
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
import { StatCard } from '../../components/common'
import { useAsync } from '../../hooks/useAsync'
import { createDoc, listDocs, newId } from '../../services/db'
import { loadReferenceCollection } from '../../services/reference'
import { formatDate, formatMoney, timeAgo } from '../../lib/format'
import type { Voucher, VoucherRedemption } from '../../types'

type TabId = 'available' | 'mine'

export function Vouchers() {
  const { uid, profile, toast } = useApp()
  const [tab, setTab] = useState<TabId>('available')
  const [busyId, setBusyId] = useState<string | null>(null)

  const reference = useAsync(async () => loadReferenceCollection<Voucher>('vouchers'), [])

  const redemptions = useAsync<VoucherRedemption[]>(async () => {
    if (!uid) return []
    return listDocs<VoucherRedemption>('voucherRedemptions', {
      where: [['farmerId', '==', uid]],
      orderBy: [['redeemedAt', 'desc']],
    })
  }, [uid])

  const vouchers = reference.data?.rows ?? []
  const mine = redemptions.data ?? []

  const available = useMemo(
    () => vouchers.filter((voucher) => voucher.expiresAt > Date.now() && voucher.verifiedPartner),
    [vouchers],
  )
  const expired = vouchers.filter((voucher) => voucher.expiresAt <= Date.now() || !voucher.verifiedPartner)

  const referralCode = profile?.farmerId ? `AGROW-${profile.farmerId.replace(/[^A-Z0-9]/g, '')}` : ''
  const totalSaved = mine.reduce((sum, row) => sum + (row.savedInr || 0), 0)

  const reserve = async (voucher: Voucher) => {
    if (!uid) return
    if (mine.some((row) => row.voucherId === voucher.id)) {
      toast('You have already reserved this voucher.', 'info')
      return
    }
    setBusyId(voucher.id)
    try {
      const estimate = Math.min(voucher.maxDiscountInr, Math.round((voucher.minPurchaseInr * voucher.discountPct) / 100))
      await createDoc<VoucherRedemption>('voucherRedemptions', {
        id: newId('rdm'),
        voucherId: voucher.id,
        voucherCode: voucher.code,
        farmerId: uid,
        redeemedAt: Date.now(),
        status: 'reserved',
        savedInr: estimate,
      })
      toast(`Voucher ${voucher.code} reserved. Show the code at the partner counter.`)
      redemptions.reload()
      setTab('mine')
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not reserve this voucher.', 'error')
    } finally {
      setBusyId(null)
    }
  }

  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast(`${label} copied.`)
    } catch {
      toast('Could not copy automatically — select and copy the text instead.', 'error')
    }
  }

  return (
    <>
      <PageHeader
        title="Vouchers & Rewards"
        subtitle="Only valid offers from verified partners."
        badge={<Badge tone="green">{available.length} live offers</Badge>}
      />

      <div className="gg-grid-stats" style={{ marginBottom: '1rem' }}>
        <StatCard label="Live vouchers" value={available.length} icon={<Ticket size={18} />} />
        <StatCard label="Vouchers reserved" value={mine.length} icon={<CheckCircle2 size={18} />} tone="blue" />
        <StatCard label="Estimated savings" value={formatMoney(totalSaved)} tone="green" hint="At minimum purchase value" />
        <StatCard label="Referral rewards" value={referralCode ? '1 code' : '—'} icon={<Gift size={18} />} tone="amber" />
      </div>

      <Tabs<TabId>
        active={tab}
        onChange={setTab}
        tabs={[
          { id: 'available', label: 'Available', count: available.length },
          { id: 'mine', label: 'My vouchers', count: mine.length },
        ]}
      />

      <div style={{ marginTop: '0.9rem' }}>
        {reference.loading ? (
          <LoadingBlock label="Loading voucher records…" />
        ) : reference.error ? (
          <ErrorBlock message={reference.error} onRetry={reference.reload} />
        ) : tab === 'available' ? (
          available.length === 0 ? (
            <EmptyState title="No live vouchers" body="Partners publish new offers regularly — check again in a few days." icon={<Ticket size={20} />} />
          ) : (
            <div className="gg-grid">
              {available.map((voucher) => {
                const reserved = mine.some((row) => row.voucherId === voucher.id)
                const estimate = Math.min(voucher.maxDiscountInr, Math.round((voucher.minPurchaseInr * voucher.discountPct) / 100))
                return (
                  <article key={voucher.id} className="card" style={{ padding: '0.85rem', display: 'grid', gap: '0.5rem' }}>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                      <Badge tone="blue">{voucher.category}</Badge>
                      {voucher.verifiedPartner ? <Badge tone="green">Verified partner</Badge> : <Badge tone="amber">Unverified</Badge>}
                    </div>
                    <div>
                      <p style={{ margin: 0, fontWeight: 800, fontSize: '0.95rem' }}>{voucher.title}</p>
                      <p style={{ margin: '0.1rem 0 0', fontSize: '0.8rem', color: 'var(--color-muted)' }}>{voucher.partner}</p>
                    </div>
                    <p style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, color: '#16612f' }}>
                      {voucher.discountPct}% off
                    </p>
                    <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--color-muted)' }}>
                      Up to {formatMoney(voucher.maxDiscountInr)} on a minimum purchase of{' '}
                      {formatMoney(voucher.minPurchaseInr)} · saves about {formatMoney(estimate)}
                    </p>
                    <p style={{ margin: 0, fontSize: '0.8rem' }}>
                      <strong>Code:</strong> <code>{voucher.code}</code>
                    </p>
                    <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--color-muted)' }}>
                      Expires {formatDate(voucher.expiresAt)}
                    </p>
                    <ul style={{ margin: 0, paddingLeft: '1.05rem', fontSize: '0.8rem' }}>
                      {voucher.instructions.map((instruction) => (
                        <li key={instruction}>{instruction}</li>
                      ))}
                    </ul>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <Button
                        size="sm"
                        variant={reserved ? 'outline' : 'primary'}
                        disabled={reserved}
                        loading={busyId === voucher.id}
                        onClick={() => reserve(voucher)}
                      >
                        {reserved ? 'Reserved' : 'Reserve voucher'}
                      </Button>
                      <Button size="sm" variant="outline" icon={<Copy size={14} aria-hidden />} onClick={() => copy(voucher.code, 'Voucher code')}>
                        Copy code
                      </Button>
                    </div>
                  </article>
                )
              })}
            </div>
          )
        ) : mine.length === 0 ? (
          <EmptyState
            title="No vouchers reserved yet"
            body="Reserve one and the code is saved to your farmer ID, ready to show at the counter."
            icon={<Ticket size={20} />}
          />
        ) : (
          <div className="table-wrap">
            <table className="gg">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Reserved</th>
                  <th>Status</th>
                  <th>Estimated saving</th>
                  <th>Voucher expires</th>
                </tr>
              </thead>
              <tbody>
                {mine.map((row) => {
                  const voucher = vouchers.find((item) => item.id === row.voucherId)
                  return (
                    <tr key={row.id}>
                      <td>
                        <code>{row.voucherCode}</code>
                      </td>
                      <td>{timeAgo(row.redeemedAt)}</td>
                      <td>
                        <Badge tone={row.status === 'used' ? 'green' : 'amber'}>{row.status}</Badge>
                      </td>
                      <td>{formatMoney(row.savedInr)}</td>
                      <td>{voucher ? formatDate(voucher.expiresAt) : '—'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="gg-grid-panels" style={{ marginTop: '1rem' }}>
        <SectionCard title="Referral reward" description="Share your code with a neighbour." icon={<Gift size={18} aria-hidden />}>
          {referralCode ? (
            <>
              <p style={{ margin: 0, fontSize: '1.15rem', fontWeight: 800, letterSpacing: '0.02em' }}>{referralCode}</p>
              <div style={{ display: 'flex', gap: 6, marginTop: '0.5rem', flexWrap: 'wrap' }}>
                <Button size="sm" variant="outline" icon={<Copy size={14} aria-hidden />} onClick={() => copy(referralCode, 'Referral code')}>
                  Copy code
                </Button>
              </div>
              <p className="hint" style={{ marginTop: 8 }}>
                The reward is credited by the platform team after the referred farmer's first delivered order. Here the
                code is only recorded — no money is credited automatically.
              </p>
            </>
          ) : (
            <p className="hint" style={{ margin: 0 }}>Your farmer ID is issued at registration; the referral code appears once it exists.</p>
          )}
        </SectionCard>

        <SectionCard title="Partner offers" description="Other verified programmes.">
          {expired.length === 0 ? (
            <p className="hint" style={{ margin: 0 }}>No expired or unverified offers in the record set.</p>
          ) : (
            <div style={{ display: 'grid', gap: 6 }}>
              {expired.map((voucher) => (
                <div key={voucher.id} style={{ fontSize: '0.84rem' }}>
                  <strong>{voucher.title}</strong> · {voucher.partner} —{' '}
                  {voucher.verifiedPartner ? `expired ${formatDate(voucher.expiresAt)}` : 'partner not verified, not shown as an offer'}
                </div>
              ))}
            </div>
          )}
          <div style={{ marginTop: '0.8rem' }}>
            <InfoNote tone="warn" title="Only verified offers are listed">
              A voucher is “Available” only when the partner is verified and it has not expired. The rest are shown
              inactive, so nothing looks live.
            </InfoNote>
          </div>
        </SectionCard>
      </div>
    </>
  )
}
