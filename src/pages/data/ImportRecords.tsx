import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, Download, FileText, Upload, XCircle } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { Badge, Button, EmptyState, PageHeader, SectionCard, TextArea } from '../../components/ui'
import { Callout } from '../../components/common'
import { createDoc, newId } from '../../services/db'
import { csvToRecords, downloadCsv } from '../../lib/csv'
import { addDaysIso, formatMoney, formatNumber } from '../../lib/format'
import { PRODUCT_CATEGORIES, QUALITY_GRADES, UNITS, type Product, type ProductCategory, type QualityGrade, type Unit } from '../../types'

const HEADER_ALIASES = {
  name: ['name', 'product', 'product name', 'crop'],
  quantity: ['quantity', 'quantity available', 'stock', 'qty', 'available stock'],
  price: ['price', 'expected price', 'price per unit', 'asking price'],
  unit: ['unit', 'units'],
  category: ['category'],
  variety: ['variety'],
  quality: ['quality', 'grade', 'quality grade'],
  harvest: ['expected harvest date', 'harvest date', 'harvest_date'],
  description: ['description', 'notes'],
}

interface ParsedRow {
  line: number
  name: string
  quantity: string
  price: string
  unit: string
  category: string
  variety: string
  quality: string
  harvest: string
  description: string
  error: string | null
  product: Product | null
}

function field(record: Record<string, string>, keys: string[]): string {
  for (const key of keys) {
    const value = record[key]
    if (value !== undefined && value !== '') return value
  }
  return ''
}

function matchOption<T extends string>(value: string, options: readonly T[]): T | null {
  if (!value) return null
  const found = options.find((option) => option.toLowerCase() === value.trim().toLowerCase())
  return found ?? null
}

const TEMPLATE = [
  {
    name: 'Organic Tomatoes',
    category: 'Vegetables',
    variety: 'PKM-1',
    quantity: 150,
    unit: 'kg',
    price: 45,
    quality: 'Grade A',
    harvest_date: addDaysIso(7),
    description: 'Field grown, hand sorted.',
  },
  {
    name: 'Fresh Spinach',
    category: 'Vegetables',
    variety: 'Local',
    quantity: 80,
    unit: 'kg',
    price: 30,
    quality: 'Grade A',
    harvest_date: addDaysIso(3),
    description: '',
  },
]

/**
 * Bulk product import from a CSV the farmer already keeps.
 *
 * Rows are validated against exactly the same rules the Add-product form uses
 * (name, quantity > 0, price > 0) before anything is written, and every bad row
 * is reported by line number instead of being silently skipped or defaulted.
 */
export function ImportRecords() {
  const { uid, profile, user, toast } = useApp()
  const [raw, setRaw] = useState('')
  const [importing, setImporting] = useState(false)
  const [result, setResult] = useState<{ created: number; failed: number } | null>(null)

  const farmLocation = [
    profile?.farmLocation?.village,
    profile?.farmLocation?.district,
    profile?.farmLocation?.state,
  ]
    .filter(Boolean)
    .join(', ')

  const rows = useMemo<ParsedRow[]>(() => {
    if (!raw.trim()) return []
    const now = Date.now()
    return csvToRecords(raw).map((record, index) => {
      const name = field(record, HEADER_ALIASES.name)
      const quantityRaw = field(record, HEADER_ALIASES.quantity)
      const priceRaw = field(record, HEADER_ALIASES.price)
      const unitRaw = field(record, HEADER_ALIASES.unit)
      const categoryRaw = field(record, HEADER_ALIASES.category)
      const qualityRaw = field(record, HEADER_ALIASES.quality)
      const harvest = field(record, HEADER_ALIASES.harvest)
      const variety = field(record, HEADER_ALIASES.variety)
      const description = field(record, HEADER_ALIASES.description)

      const quantity = Number(quantityRaw.replace(/[₹,\s]/g, ''))
      const price = Number(priceRaw.replace(/[₹,\s]/g, ''))
      const unit = unitRaw ? matchOption<Unit>(unitRaw, UNITS) : 'kg'
      const category = categoryRaw ? matchOption<ProductCategory>(categoryRaw, PRODUCT_CATEGORIES) : 'Other agricultural products'
      const quality = qualityRaw ? matchOption<QualityGrade>(qualityRaw, QUALITY_GRADES) : 'Grade A'

      let error: string | null = null
      if (!name) error = 'Missing product name.'
      else if (!quantityRaw) error = 'Missing quantity.'
      else if (!Number.isFinite(quantity) || quantity <= 0) error = 'Quantity must be a number greater than zero.'
      else if (!priceRaw) error = 'Missing price.'
      else if (!Number.isFinite(price) || price <= 0) error = 'Price must be a number greater than zero.'
      else if (!unit) error = `Unit “${unitRaw}” is not one of: ${UNITS.join(', ')}.`
      else if (!category) error = `Category “${categoryRaw}” is not one of: ${PRODUCT_CATEGORIES.join(', ')}.`
      else if (!quality) error = `Quality “${qualityRaw}” is not one of: ${QUALITY_GRADES.join(', ')}.`

      const product: Product | null =
        error || !unit || !category || !quality
          ? null
          : {
              id: newId('prd'),
              farmerId: uid ?? '',
              productCode: `AGP-${newId('').slice(0, 6).toUpperCase()}`,
              name,
              category,
              variety,
              images: [],
              quantityAvailable: quantity,
              unit,
              expectedHarvestDate: harvest || addDaysIso(7),
              actualHarvestDate: '',
              expectedPrice: price,
              quality,
              cultivationMethod: '',
              farmLocation,
              description,
              organicCertification: '',
              availability: 'available',
              soldQuantity: 0,
              createdAt: now,
              updatedAt: now,
            }

      return {
        line: index + 2, // +1 for the header, +1 for 1-based lines
        name,
        quantity: quantityRaw,
        price: priceRaw,
        unit: unitRaw || 'kg',
        category: categoryRaw || 'Other agricultural products',
        variety,
        quality: qualityRaw || 'Grade A',
        harvest,
        description,
        error,
        product,
      }
    })
  }, [farmLocation, raw, uid])

  const valid = rows.filter((row) => row.product)
  const invalid = rows.filter((row) => !row.product)

  const runImport = async () => {
    if (!uid || valid.length === 0 || importing) return
    setImporting(true)
    setResult(null)
    let created = 0
    let failed = 0
    for (const row of valid) {
      if (!row.product) continue
      try {
        await createDoc<Product>('products', row.product)
        created += 1
      } catch {
        failed += 1
      }
    }
    setImporting(false)
    setResult({ created, failed })
    if (created > 0) {
      toast(`${formatNumber(created)} products imported.`)
      setRaw('')
    } else {
      toast('No products could be imported.', 'error')
    }
  }

  return (
    <>
      <PageHeader
        title="Import"
        subtitle="Bulk-add products from a CSV file. Nothing saves until you press Import."
        badge={<span className="badge badge-green">Adds to your listings</span>}
        actions={
          <Button
            variant="outline"
            size="sm"
            icon={<Download size={15} aria-hidden />}
            onClick={() => downloadCsv('agrigrow-import-template', TEMPLATE)}
          >
            Download template
          </Button>
        }
      />

      <SectionCard title="Choose a CSV file" icon={<Upload size={18} aria-hidden />}>
        <div style={{ display: 'grid', gap: '0.75rem' }}>
          <div>
            <label htmlFor="import-file" className="label">
              CSV file
            </label>
            <input
              id="import-file"
              type="file"
              accept=".csv,text/csv"
              className="input"
              onChange={async (event) => {
                const file = event.target.files?.[0]
                if (!file) return
                setResult(null)
                setRaw(await file.text())
              }}
            />
            <p className="hint" style={{ marginTop: 4 }}>
              Required: <code>name</code>, <code>quantity</code>, <code>price</code>. Optional:{' '}
              <code>category</code>, <code>variety</code>, <code>unit</code>, <code>quality</code>,{' '}
              <code>harvest_date</code>, <code>description</code>.
            </p>
          </div>

          <TextArea
            label="…or paste the CSV here"
            rows={7}
            value={raw}
            onChange={(event) => {
              setResult(null)
              setRaw(event.target.value)
            }}
            placeholder={'name,quantity,price,unit,category\nOrganic Tomatoes,150,45,kg,Vegetables'}
            hint="First row must be the header."
          />
        </div>
      </SectionCard>

      {result ? (
        <div style={{ marginTop: '1rem' }}>
          <SectionCard title="Import result" icon={<CheckCircle2 size={18} aria-hidden />}>
            <p style={{ margin: 0, fontSize: '0.95rem' }}>
              <strong>{formatNumber(result.created)}</strong> products added
              {result.failed ? ` · ${formatNumber(result.failed)} failed` : ''}.
            </p>
            <p className="hint" style={{ margin: '0.2rem 0 0.75rem' }}>
              They are live listings now. Check quantity and price.
            </p>
            <Link className="btn btn-primary btn-sm" to="/app/products">
              Open your products
            </Link>
          </SectionCard>
        </div>
      ) : null}

      {rows.length > 0 ? (
        <div style={{ marginTop: '1rem' }}>
          <SectionCard
            title="Preview"
            icon={<FileText size={18} aria-hidden />}
            actions={
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <Badge tone="green">{formatNumber(valid.length)} ready</Badge>
                {invalid.length ? <Badge tone="red">{formatNumber(invalid.length)} with errors</Badge> : null}
              </div>
            }
          >
            <div className="table-wrap">
              <table className="gg">
                <thead>
                  <tr>
                    <th scope="col">Line</th>
                    <th scope="col">Product</th>
                    <th scope="col">Qty</th>
                    <th scope="col">Price</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, 50).map((row) => (
                    <tr key={row.line}>
                      <td>{row.line}</td>
                      <td>
                        <strong>{row.name || '—'}</strong>
                        <span style={{ display: 'block', fontSize: '0.76rem', color: 'var(--color-muted)' }}>
                          {row.category}
                          {row.variety ? ` · ${row.variety}` : ''}
                        </span>
                      </td>
                      <td>
                        {row.quantity || '—'} {row.unit}
                      </td>
                      <td>{row.price ? `${formatMoney(Number(row.price.replace(/[₹,\s]/g, '')) || 0)}` : '—'}</td>
                      <td>
                        {row.error ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--color-danger-ink)', fontSize: '0.8rem', fontWeight: 600 }}>
                            <XCircle size={14} aria-hidden />
                            {row.error}
                          </span>
                        ) : (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#16612f', fontSize: '0.8rem', fontWeight: 600 }}>
                            <CheckCircle2 size={14} aria-hidden />
                            Ready
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length > 50 ? (
              <p className="hint" style={{ marginTop: 8 }}>
                Showing the first 50 of {formatNumber(rows.length)} rows. All valid rows are imported.
              </p>
            ) : null}

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: '0.9rem', alignItems: 'center' }}>
              <Button onClick={runImport} loading={importing} disabled={valid.length === 0} icon={<Upload size={16} aria-hidden />}>
                Import {formatNumber(valid.length)} product{valid.length === 1 ? '' : 's'}
              </Button>
              <Button variant="outline" onClick={() => { setRaw(''); setResult(null) }} disabled={importing}>
                Clear
              </Button>
              {invalid.length ? (
                <span className="hint">Bad rows are skipped.</span>
              ) : null}
            </div>
          </SectionCard>
        </div>
      ) : raw.trim() ? null : (
        <div style={{ marginTop: '1rem' }}>
          <EmptyState
            title="No rows read yet"
            body="Download the template, fill one row per product, then choose the file."
            icon={<Upload size={20} />}
          />
        </div>
      )}

      <div style={{ marginTop: '1rem', display: 'grid', gap: '0.75rem' }}>
        <Callout title="What import will not do" tone="warn">
          It only adds new listings to your own account. It never edits or deletes existing products, and never touches
          orders or payments. Add photos afterwards on each listing.
        </Callout>
        <p className="hint" style={{ margin: 0 }}>
          Added under Farmer ID {profile?.farmerId || user?.farmerId || 'pending'} and visible to buyers at once.
        </p>
      </div>
    </>
  )
}
