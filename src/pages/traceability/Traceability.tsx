import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Copy, Download, Plus, Printer, QrCode, Truck } from 'lucide-react'
import QRCode from 'qrcode'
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
import { FormGrid, KeyValue } from '../../components/common'
import { useAsync } from '../../hooks/useAsync'
import { createDoc, listDocs, newId, updateDocById } from '../../services/db'
import { addDaysIso, formatDate, formatNumber, todayIso } from '../../lib/format'
import { QUALITY_GRADES, UNITS, type Product, type ProductBatch, type QualityGrade, type Unit } from '../../types'

const DELIVERY_FLOW: ProductBatch['deliveryStatus'][] = ['at-farm', 'picked-up', 'in-transit', 'delivered']

export function Traceability() {
  const { uid, profile, toast } = useApp()
  const [params] = useSearchParams()
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [qrMap, setQrMap] = useState<Record<string, string>>({})

  const state = useAsync(async () => {
    if (!uid) return { products: [] as Product[], batches: [] as ProductBatch[] }
    const [products, batches] = await Promise.all([
      listDocs<Product>('products', { where: [['farmerId', '==', uid]] }),
      listDocs<ProductBatch>('productBatches', { where: [['farmerId', '==', uid]], orderBy: [['createdAt', 'desc']] }),
    ])
    return { products, batches }
  }, [uid])

  const products = state.data?.products ?? []
  const batches = state.data?.batches ?? []

  const [form, setForm] = useState({
    productId: '',
    harvestDate: todayIso(),
    quantity: '',
    unit: 'kg' as Unit,
    quality: 'Grade A' as QualityGrade,
    cultivationMethod: '',
  })

  useEffect(() => {
    const requested = params.get('product')
    if (requested && products.some((product) => product.id === requested)) {
      const product = products.find((item) => item.id === requested)!
      setForm({
        productId: product.id,
        harvestDate: product.actualHarvestDate || product.expectedHarvestDate || todayIso(),
        quantity: String(product.quantityAvailable),
        unit: product.unit,
        quality: product.quality,
        cultivationMethod: product.cultivationMethod,
      })
      setOpen(true)
    }
  }, [params, products])

  // QR images are generated client-side; nothing is uploaded.
  useEffect(() => {
    let active = true
    void (async () => {
      const next: Record<string, string> = {}
      for (const batch of batches) {
        try {
          next[batch.id] = await QRCode.toDataURL(verifyUrl(batch.batchCode), {
            width: 480,
            margin: 1,
            color: { dark: '#14532D', light: '#FFFFFF' },
            errorCorrectionLevel: 'M',
          })
        } catch {
          /* one failed QR must not break the page */
        }
      }
      if (active) setQrMap(next)
    })()
    return () => {
      active = false
    }
  }, [batches])

  const selectedProduct = products.find((product) => product.id === form.productId)

  const create = async () => {
    if (!uid) return
    if (!selectedProduct) {
      toast('Choose the product this batch belongs to.', 'error')
      return
    }
    if (!form.quantity || Number(form.quantity) <= 0) {
      toast('Enter the batch quantity.', 'error')
      return
    }
    setSaving(true)
    try {
      const now = Date.now()
      const batchCode = `AGB${now.toString(36).toUpperCase().slice(-5)}${Math.floor(Math.random() * 90 + 10)}`
      const batch: ProductBatch = {
        id: newId('bat'),
        batchCode,
        farmerId: uid,
        farmerPublicName: profile?.fullName || 'AgriGrow farmer',
        productId: selectedProduct.id,
        productName: selectedProduct.name,
        variety: selectedProduct.variety,
        harvestDate: form.harvestDate,
        cultivationMethod: form.cultivationMethod || selectedProduct.cultivationMethod,
        quality: form.quality,
        village: profile?.farmLocation?.village ?? '',
        district: profile?.farmLocation?.district ?? '',
        state: profile?.farmLocation?.state ?? '',
        quantity: Number(form.quantity),
        unit: form.unit,
        journey: [
          { at: now, label: 'Batch created', detail: `Harvested ${formatDate(form.harvestDate)} at ${profile?.farmLocation?.village ?? 'the farm'}.` },
        ],
        deliveryStatus: 'at-farm',
        createdAt: now,
        updatedAt: now,
      }
      await createDoc<ProductBatch>('productBatches', batch)
      toast(`Batch ${batchCode} created with its QR code.`)
      setOpen(false)
      setForm({ productId: '', harvestDate: todayIso(), quantity: '', unit: 'kg', quality: 'Grade A', cultivationMethod: '' })
      state.reload()
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not create the batch.', 'error')
    } finally {
      setSaving(false)
    }
  }

  const advance = async (batch: ProductBatch) => {
    const index = DELIVERY_FLOW.indexOf(batch.deliveryStatus)
    const next = DELIVERY_FLOW[index + 1]
    if (!next) return
    setBusyId(batch.id)
    try {
      await updateDocById<ProductBatch>('productBatches', batch.id, {
        deliveryStatus: next,
        updatedAt: Date.now(),
        journey: [
          ...batch.journey,
          {
            at: Date.now(),
            label: next.replace(/-/g, ' ').replace(/^\w/, (character) => character.toUpperCase()),
            detail:
              next === 'picked-up'
                ? 'Collected by the assigned transporter at the farm gate.'
                : next === 'in-transit'
                  ? 'On the road to the destination market or buyer.'
                  : 'Handed over to the buyer; traceability record complete.',
          },
        ],
      })
      toast(`Batch ${batch.batchCode} → ${next.replace(/-/g, ' ')}.`)
      state.reload()
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not update the batch.', 'error')
    } finally {
      setBusyId(null)
    }
  }

  const copyLink = async (batch: BatchRow) => {
    try {
      await navigator.clipboard.writeText(verifyUrl(batch.batchCode))
      toast('Verification link copied. It opens without a login.')
    } catch {
      toast('Could not copy automatically — you can long-press the link instead.', 'error')
    }
  }

  const printLabel = (batch: ProductBatch, qr: string | undefined) => {
    const win = window.open('', '_blank', 'width=520,height=640')
    if (!win || !qr) {
      toast('Allow pop-ups to print a label, or download the QR image instead.', 'error')
      return
    }
    win.document.write(`<!doctype html><html><head><title>AgriGrow label ${batch.batchCode}</title>
      <style>
        body{font-family:system-ui,sans-serif;margin:0;padding:16px;}
        .label{border:2px dashed #14532D;border-radius:12px;padding:16px;display:flex;gap:14px;align-items:center;width:460px}
        .label img{width:150px;height:150px}
        h1{font-size:17px;margin:0 0 4px}
        p{margin:2px 0;font-size:12px}
        .code{font-family:monospace;font-size:14px;font-weight:700;margin-top:6px}
      </style></head><body>
      <div class="label">
        <img src="${qr}" alt="Batch QR code" />
        <div>
          <h1>${escapeHtml(batch.productName)}</h1>
          <p>${escapeHtml(batch.variety || 'Variety not specified')} · ${escapeHtml(batch.quality)}</p>
          <p>Harvested ${escapeHtml(formatDate(batch.harvestDate))}</p>
          <p>${escapeHtml(batch.farmerPublicName)} · ${escapeHtml(batch.village)}, ${escapeHtml(batch.district)}</p>
          <p>${formatNumber(batch.quantity)} ${batch.unit}</p>
          <p class="code">${escapeHtml(batch.batchCode)}</p>
          <p>Scan to trace this batch on AgriGrow</p>
        </div>
      </div>
      <script>window.onload=function(){window.print()}</script>
      </body></html>`)
    win.document.close()
  }

  const stats = useMemo(
    () => ({
      total: batches.length,
      atFarm: batches.filter((batch) => batch.deliveryStatus === 'at-farm').length,
      moving: batches.filter((batch) => batch.deliveryStatus === 'in-transit' || batch.deliveryStatus === 'picked-up').length,
      delivered: batches.filter((batch) => batch.deliveryStatus === 'delivered').length,
    }),
    [batches],
  )

  return (
    <>
      <PageHeader
        title="QR Traceability"
        subtitle="A printable QR per batch. Buyers see the farm, harvest and journey — never your phone or address."
        badge={<Badge tone="green">{stats.total} batches</Badge>}
        actions={
          <Button
            icon={<Plus size={16} aria-hidden />}
            onClick={() => setOpen(true)}
            disabled={!products.length}
          >
            Create batch
          </Button>
        }
      />

      {!products.length ? (
        <div style={{ marginBottom: '1rem' }}>
          <InfoNote tone="warn" title="No products to trace yet">
            Create a product listing first — a batch always belongs to a product you have listed.
          </InfoNote>
        </div>
      ) : null}

      <div className="gg-grid-stats" style={{ marginBottom: '1rem' }}>
        <SectionCard title="At farm">
          <p style={{ margin: 0, fontSize: '1.4rem', fontWeight: 800 }}>{stats.atFarm}</p>
          <p className="hint" style={{ margin: 0 }}>Batches still with you</p>
        </SectionCard>
        <SectionCard title="Moving">
          <p style={{ margin: 0, fontSize: '1.4rem', fontWeight: 800 }}>{stats.moving}</p>
          <p className="hint" style={{ margin: 0 }}>Picked up or in transit</p>
        </SectionCard>
        <SectionCard title="Delivered">
          <p style={{ margin: 0, fontSize: '1.4rem', fontWeight: 800 }}>{stats.delivered}</p>
          <p className="hint" style={{ margin: 0 }}>Journey complete</p>
        </SectionCard>
        <SectionCard title="Total batches">
          <p style={{ margin: 0, fontSize: '1.4rem', fontWeight: 800 }}>{stats.total}</p>
          <p className="hint" style={{ margin: 0 }}>Each with a unique QR</p>
        </SectionCard>
      </div>

      <SectionCard title="Batches" description="Print, download or copy the public link." icon={<QrCode size={18} aria-hidden />}>
        {state.loading ? (
          <LoadingBlock label="Loading batch records…" />
        ) : state.error ? (
          <ErrorBlock message={state.error} onRetry={state.reload} />
        ) : batches.length === 0 ? (
          <EmptyState
            title="No batches yet"
            body="Create a batch, print the QR and attach it to the crate."
            icon={<QrCode size={20} />}
            action={<Button onClick={() => setOpen(true)} disabled={!products.length}>Create the first batch</Button>}
          />
        ) : (
          <div className="gg-grid">
            {batches.map((batch) => {
              const qr = qrMap[batch.id]
              const index = DELIVERY_FLOW.indexOf(batch.deliveryStatus)
              const next = DELIVERY_FLOW[index + 1]
              return (
                <article key={batch.id} className="card-flat" style={{ padding: '0.85rem', display: 'grid', gap: '0.6rem' }}>
                  <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    {qr ? (
                      <img src={qr} alt={`QR code for batch ${batch.batchCode}`} style={{ width: 84, height: 84, borderRadius: 8 }} />
                    ) : (
                      <span style={{ width: 84, height: 84, borderRadius: 8, background: 'var(--color-mint)', display: 'grid', placeItems: 'center' }}>
                        <QrCode size={28} aria-hidden />
                      </span>
                    )}
                    <div style={{ minWidth: 0 }}>
                      <p style={{ margin: 0, fontWeight: 800, fontSize: '0.95rem' }}>{batch.productName}</p>
                      <p style={{ margin: '0.1rem 0 0', fontSize: '0.8rem', color: 'var(--color-muted)' }}>
                        {batch.variety || 'Variety not set'} · {batch.quality}
                      </p>
                      <p style={{ margin: '0.1rem 0 0', fontSize: '0.78rem', fontFamily: 'monospace', fontWeight: 700 }}>
                        {batch.batchCode}
                      </p>
                      <StatusPill status={batch.deliveryStatus} />
                    </div>
                  </div>

                  <dl style={{ margin: 0 }}>
                    <KeyValue label="Harvested" value={formatDate(batch.harvestDate)} />
                    <KeyValue label="Quantity" value={`${formatNumber(batch.quantity)} ${batch.unit}`} />
                    <KeyValue label="Farm" value={[batch.village, batch.district].filter(Boolean).join(', ') || '—'} />
                    <KeyValue label="Cultivation" value={batch.cultivationMethod || 'Not specified'} />
                  </dl>

                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {qr ? (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          icon={<Printer size={14} aria-hidden />}
                          onClick={() => printLabel(batch, qr)}
                        >
                          Print label
                        </Button>
                        <a className="btn btn-outline btn-sm" href={qr} download={`agrigrow-batch-${batch.batchCode}.png`}>
                          <Download size={14} aria-hidden />
                          Download QR
                        </a>
                      </>
                    ) : null}
                    <Button size="sm" variant="outline" icon={<Copy size={14} aria-hidden />} onClick={() => copyLink(batch)}>
                      Copy link
                    </Button>
                    {next ? (
                      <Button size="sm" loading={busyId === batch.id} icon={<Truck size={14} aria-hidden />} onClick={() => advance(batch)}>
                        Mark {next.replace(/-/g, ' ')}
                      </Button>
                    ) : null}
                  </div>

                  <details>
                    <summary style={{ cursor: 'pointer', fontSize: '0.82rem', fontWeight: 700, color: 'var(--color-primary-ink)' }}>
                      Journey ({batch.journey.length} steps)
                    </summary>
                    <ol style={{ margin: '0.4rem 0 0', paddingLeft: '1.05rem', fontSize: '0.8rem' }}>
                      {batch.journey.map((step, stepIndex) => (
                        <li key={`${step.at}_${stepIndex}`}>
                          <strong>{step.label}</strong> · {formatDate(step.at)} — {step.detail}
                        </li>
                      ))}
                    </ol>
                  </details>
                </article>
              )
            })}
          </div>
        )}
      </SectionCard>

      <div style={{ marginTop: '1rem' }}>
        <InfoNote tone="info" title="What a buyer sees when they scan">
          The buyer sees the product, variety, harvest date, cultivation, grade, village, district, delivery status and
          journey. Never your phone, address, farmer ID or bank details.
        </InfoNote>
      </div>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Create a batch"
        footer={
          <>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button onClick={create} loading={saving}>
              Create batch and QR
            </Button>
          </>
        }
      >
        <div style={{ display: 'grid', gap: '0.85rem' }}>
          <Select
            label="Product"
            value={form.productId}
            onChange={(event) => {
              const product = products.find((item) => item.id === event.target.value)
              setForm({
                ...form,
                productId: event.target.value,
                quantity: product ? String(product.quantityAvailable) : form.quantity,
                unit: product?.unit ?? form.unit,
                quality: product?.quality ?? form.quality,
                cultivationMethod: product?.cultivationMethod ?? form.cultivationMethod,
                harvestDate: product?.actualHarvestDate || form.harvestDate,
              })
            }}
            options={products.map((product) => ({
              value: product.id,
              label: `${product.name} — ${product.productCode}`,
            }))}
            placeholder="Select a listed product"
          />
          <FormGrid>
            <TextInput
              label="Harvest date"
              type="date"
              max={addDaysIso(1)}
              value={form.harvestDate}
              onChange={(event) => setForm({ ...form, harvestDate: event.target.value })}
            />
            <TextInput
              label="Batch quantity"
              type="number"
              min={0}
              step="0.1"
              value={form.quantity}
              onChange={(event) => setForm({ ...form, quantity: event.target.value })}
            />
            <Select
              label="Unit"
              value={form.unit}
              onChange={(event) => setForm({ ...form, unit: event.target.value as Unit })}
              options={UNITS}
            />
            <Select
              label="Quality grade"
              value={form.quality}
              onChange={(event) => setForm({ ...form, quality: event.target.value as QualityGrade })}
              options={QUALITY_GRADES}
            />
          </FormGrid>
          <TextInput
            label="Cultivation method"
            value={form.cultivationMethod}
            onChange={(event) => setForm({ ...form, cultivationMethod: event.target.value })}
            placeholder="e.g. Conventional, SRI, organic (transition)"
          />
          <p className="hint" style={{ margin: 0 }}>
            A batch code is generated for you. Claim organic only if certified.
          </p>
        </div>
      </Modal>
    </>
  )
}

type BatchRow = Pick<ProductBatch, 'batchCode'>

function verifyUrl(batchCode: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : ''
  return `${origin}/verify/${batchCode}`
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}
