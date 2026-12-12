import { Link, useParams } from 'react-router-dom'
import { CheckCircle2, MapPin, QrCode, Sprout } from 'lucide-react'
import { useAsync } from '../../hooks/useAsync'
import { ErrorBlock, LoadingBlock, SectionCard, StatusPill } from '../../components/ui'
import { KeyValue } from '../../components/common'
import { listDocs } from '../../services/db'
import { formatDate, formatDateTime, formatNumber } from '../../lib/format'
import type { ProductBatch } from '../../types'

/**
 * Public batch verification page — the target of every batch QR code.
 * Deliberately shows only approved public identity fields: product, harvest,
 * cultivation, quality, village/district and the transport journey. No phone
 * number, address, farmer ID or bank detail is exposed.
 */
export function VerifyBatch() {
  const { batchCode = '' } = useParams()

  const state = useAsync<ProductBatch | null>(async () => {
    if (!batchCode) return null
    const rows = await listDocs<ProductBatch>('productBatches', { where: [['batchCode', '==', batchCode]] })
    return rows[0] ?? null
  }, [batchCode])

  return (
    <div style={{ minHeight: '100dvh', background: 'var(--color-canvas)' }}>
      <header style={{ background: 'var(--color-deep)', color: '#fff', padding: '1rem' }}>
        <div style={{ maxWidth: 720, margin: '0 auto', display: 'flex', alignItems: 'center', gap: 10 }}>
          <span
            aria-hidden
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              background: 'rgba(244,197,66,0.18)',
              color: 'var(--color-accent)',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            <Sprout size={20} />
          </span>
          <div>
            <p style={{ margin: 0, fontWeight: 800 }}>AgriGrow batch verification</p>
            <p style={{ margin: 0, fontSize: '0.75rem', color: '#a9c9b4' }}>
              Scanned code <code>{batchCode}</code>
            </p>
          </div>
        </div>
      </header>

      <main style={{ maxWidth: 720, margin: '0 auto', padding: '1rem' }}>
        {state.loading ? (
          <LoadingBlock label="Looking up this batch…" />
        ) : state.error ? (
          <ErrorBlock message={state.error} onRetry={state.reload} />
        ) : !state.data ? (
          <SectionCard title="Batch not found">
            <p style={{ margin: 0 }}>
              No batch is registered under the code <strong>{batchCode}</strong>. Check the label, or ask the farmer.
            </p>
            <p style={{ marginTop: '0.8rem' }}>
              <Link className="btn btn-outline btn-sm" to="/">
                Go to AgriGrow
              </Link>
            </p>
          </SectionCard>
        ) : (
          (() => {
            const batch = state.data!
            return (
              <div style={{ display: 'grid', gap: '1rem' }}>
                <SectionCard title={batch.productName} description={`Batch ${batch.batchCode}`}>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: '0.7rem' }}>
                    <span className="badge badge-green">
                      <CheckCircle2 size={13} aria-hidden />
                      Registered AgriGrow batch
                    </span>
                    <StatusPill status={batch.deliveryStatus} />
                  </div>
                  <dl style={{ margin: 0 }}>
                    <KeyValue label="Variety" value={batch.variety || 'Not specified'} />
                    <KeyValue label="Quality grade" value={batch.quality} />
                    <KeyValue label="Harvest date" value={formatDate(batch.harvestDate)} />
                    <KeyValue label="Cultivation method" value={batch.cultivationMethod || 'Not specified'} />
                    <KeyValue label="Quantity in batch" value={`${formatNumber(batch.quantity)} ${batch.unit}`} />
                    <KeyValue label="Farmer" value={batch.farmerPublicName} />
                    <KeyValue
                      label="Farm location"
                      value={
                        <span style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                          <MapPin size={14} aria-hidden />
                          {[batch.village, batch.district, batch.state].filter(Boolean).join(', ')}
                        </span>
                      }
                    />
                  </dl>
                  <p className="hint" style={{ marginTop: '0.6rem' }}>
                    Contact details are not shown. Quality is self-declared unless a certification body is named.
                  </p>
                </SectionCard>

                <SectionCard title="Journey" description="From the farm to you.">
                  <ol style={{ margin: 0, paddingLeft: '1.1rem', display: 'grid', gap: 8 }}>
                    {batch.journey.map((step, index) => (
                      <li key={`${step.at}_${index}`} style={{ fontSize: '0.88rem' }}>
                        <strong>{step.label}</strong>
                        <div style={{ fontSize: '0.78rem', color: 'var(--color-muted)' }}>
                          {formatDateTime(step.at)} — {step.detail}
                        </div>
                      </li>
                    ))}
                  </ol>
                </SectionCard>

                <SectionCard title="How this works" icon={<QrCode size={18} aria-hidden />}>
                  <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--color-muted)' }}>
                    One QR per batch, pointing at this page. Entries are added by the farmer — a record of what was
                    declared, not a laboratory certification.
                  </p>
                  <p style={{ marginTop: '0.8rem' }}>
                    <Link className="btn btn-primary btn-sm" to="/">
                      Learn about AgriGrow
                    </Link>
                  </p>
                </SectionCard>
              </div>
            )
          })()
        )}
      </main>
    </div>
  )
}
