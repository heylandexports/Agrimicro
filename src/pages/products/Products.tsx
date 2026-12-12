import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Package, Pencil, Plus, QrCode, Search, Trash2 } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import {
  Button,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  Modal,
  PageHeader,
  SearchInput,
  SectionCard,
  Select,
  Tabs,
  TextArea,
  TextInput,
} from '../../components/ui'
import { ConfirmModal, FormGrid, ImagePicker } from '../../components/common'
import { ProductCard } from '../../components/ProductCard'
import { useAsync } from '../../hooks/useAsync'
import { createDoc, deleteDocById, listDocs, newId, updateDocById } from '../../services/db'
import { availabilityForQuantity } from '../../lib/produce'
import { addDaysIso, formatDate, formatMoney, formatNumber, todayIso } from '../../lib/format'
import {
  PRODUCT_CATEGORIES,
  QUALITY_GRADES,
  UNITS,
  type Order,
  type Product,
  type ProductCategory,
  type QualityGrade,
  type Unit,
} from '../../types'
import { ALL_CROPS } from '../../data/geo'

type TabId = 'active' | 'unavailable' | 'sold'

const BLANK = (farmerId: string, farmLocation: string): Product => ({
  id: '',
  farmerId,
  productCode: '',
  name: '',
  category: 'Vegetables',
  variety: '',
  images: [],
  quantityAvailable: 0,
  unit: 'kg',
  expectedHarvestDate: addDaysIso(7),
  actualHarvestDate: '',
  expectedPrice: 0,
  quality: 'Grade A',
  cultivationMethod: '',
  farmLocation,
  description: '',
  organicCertification: '',
  availability: 'available',
  soldQuantity: 0,
  createdAt: Date.now(),
  updatedAt: Date.now(),
})

export function Products() {
  const { uid, profile, toast } = useApp()
  const [params, setParams] = useSearchParams()

  const state = useAsync<Product[]>(async () => {
    if (!uid) return []
    return listDocs<Product>('products', { where: [['farmerId', '==', uid]], orderBy: [['createdAt', 'desc']] })
  }, [uid])

  const ordersState = useAsync<Order[]>(async () => {
    if (!uid) return []
    return listDocs<Order>('orders', { where: [['farmerId', '==', uid]] })
  }, [uid])

  const [tab, setTab] = useState<TabId>('active')
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('')
  const [editing, setEditing] = useState<Product | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null)

  const farmLocation = [
    profile?.farmLocation?.village,
    profile?.farmLocation?.district,
    profile?.farmLocation?.state,
  ]
    .filter(Boolean)
    .join(', ')

  useEffect(() => {
    if (params.get('new') === '1' && uid) {
      setEditing(BLANK(uid, farmLocation))
      const next = new URLSearchParams(params)
      next.delete('new')
      setParams(next, { replace: true })
    }
  }, [farmLocation, params, setParams, uid])

  const products = state.data ?? []
  const orders = ordersState.data ?? []

  const filtered = useMemo(() => {
    return products.filter((product) => {
      if (tab === 'active' && product.availability !== 'available') return false
      if (tab === 'unavailable' && product.availability !== 'unavailable') return false
      if (tab === 'sold' && product.availability !== 'sold-out' && product.soldQuantity === 0) return false
      if (category && product.category !== category) return false
      if (search.trim()) {
        const haystack = `${product.name} ${product.variety} ${product.productCode} ${product.category}`.toLowerCase()
        if (!haystack.includes(search.trim().toLowerCase())) return false
      }
      return true
    })
  }, [category, products, search, tab])

  const salesFor = (productId: string) =>
    orders.filter((order) => order.productId === productId && order.status === 'delivered')

  const save = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!editing || !uid) return
    setFormError(null)
    if (!editing.name.trim()) {
      setFormError('Please enter the product name.')
      return
    }
    if (!editing.quantityAvailable || editing.quantityAvailable <= 0) {
      setFormError('Available quantity must be greater than zero.')
      return
    }
    if (!editing.expectedPrice || editing.expectedPrice <= 0) {
      setFormError('Enter the price per unit you expect to receive.')
      return
    }
    setSaving(true)
    const now = Date.now()
    const payload: Product = {
      ...editing,
      name: editing.name.trim(),
      productCode: editing.productCode || `AGP-${now.toString(36).toUpperCase().slice(-6)}`,
      farmLocation: editing.farmLocation || farmLocation,
      updatedAt: now,
    }
    try {
      if (editing.id) {
        await updateDocById<Product>('products', editing.id, payload)
        toast('Product updated.')
      } else {
        const created: Product = { ...payload, id: newId('prd'), createdAt: now }
        await createDoc<Product>('products', created)
        toast('Product added. Buyers can now find it.')
      }
      setEditing(null)
      state.reload()
    } catch (caught) {
      const message = caught instanceof Error ? caught.message : 'Could not save the product.'
      setFormError(message)
      toast(message, 'error')
    } finally {
      setSaving(false)
    }
  }

  const setAvailability = async (product: Product, availability: Product['availability']) => {
    try {
      await updateDocById<Product>('products', product.id, { availability, updatedAt: Date.now() })
      toast(
        availability === 'sold-out'
          ? `${product.name} marked sold out.`
          : availability === 'unavailable'
            ? `${product.name} hidden from buyers.`
            : `${product.name} is available again.`,
      )
      state.reload()
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not update availability.', 'error')
    }
  }

  /** ±10 stock stepper — same write path and status rules as the dashboard. */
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
        state.setData(
          current.map((row) =>
            row.id === product.id
              ? { ...row, quantityAvailable, availability, updatedAt: Date.now() }
              : row,
          ),
        )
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

  const remove = async () => {
    if (!deleteTarget) return
    try {
      await deleteDocById('products', deleteTarget.id)
      toast(`${deleteTarget.name} deleted.`)
      setDeleteTarget(null)
      state.reload()
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not delete this product.', 'error')
    }
  }

  return (
    <>
      <PageHeader
        title="Your Products"
        subtitle="Keep quantity and price current."
        actions={
          <Button icon={<Plus size={17} aria-hidden />} onClick={() => setEditing(BLANK(uid ?? '', farmLocation))}>
            Add product
          </Button>
        }
      />

      <SectionCard title="Listings" icon={<Package size={18} aria-hidden />}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: '0.9rem' }}>
          <Tabs<TabId>
            active={tab}
            onChange={setTab}
            tabs={[
              { id: 'active', label: 'Active', count: products.filter((item) => item.availability === 'available').length },
              { id: 'unavailable', label: 'Paused', count: products.filter((item) => item.availability === 'unavailable').length },
              {
                id: 'sold',
                label: 'Sold / sold out',
                count: products.filter((item) => item.availability === 'sold-out' || item.soldQuantity > 0).length,
              },
            ]}
          />
          <span style={{ flex: 1 }} />
          <SearchInput value={search} onChange={setSearch} placeholder="Search by name, variety or code" />
          <label htmlFor="product-category-filter" className="sr-only" style={{ position: 'absolute', left: -9999 }}>
            Filter by category
          </label>
          <select
            id="product-category-filter"
            className="select"
            style={{ width: 'auto', minHeight: 44 }}
            value={category}
            onChange={(event) => setCategory(event.target.value)}
          >
            <option value="">All categories</option>
            {PRODUCT_CATEGORIES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        {state.loading ? (
          <LoadingBlock label="Loading your listings…" />
        ) : state.error ? (
          <ErrorBlock message={state.error} onRetry={state.reload} />
        ) : filtered.length === 0 ? (
          <EmptyState
            title={products.length ? 'Nothing matches this filter' : 'No products listed yet'}
            body={
              products.length
                ? 'Try another tab or search.'
                : 'Add a crop so buyers can find it.'
            }
            icon={<Package size={20} />}
            action={
              !products.length ? (
                <Button icon={<Plus size={17} aria-hidden />} onClick={() => setEditing(BLANK(uid ?? '', farmLocation))}>
                  Add your first product
                </Button>
              ) : null
            }
          />
        ) : (
          <div className="gg-product-grid">
            {filtered.map((product) => {
              const sales = salesFor(product.id)
              const soldValue = sales.reduce((sum, order) => sum + order.goodsAmount, 0)
              return (
                <ProductCard
                  key={product.id}
                  product={product}
                  onAdjust={adjustStock}
                  footer={
                    <>
                      <p className="hint" style={{ margin: 0 }}>
                        {product.productCode} · {product.variety || 'Variety not set'} · harvest{' '}
                        {formatDate(product.expectedHarvestDate)}
                        {product.actualHarvestDate ? ` · harvested ${formatDate(product.actualHarvestDate)}` : ''}
                        {sales.length ? ` · ${sales.length} delivered · ${formatMoney(soldValue)}` : ''}
                      </p>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        <Button size="sm" variant="outline" icon={<Pencil size={15} aria-hidden />} onClick={() => setEditing(product)}>
                          Edit
                        </Button>
                        <Link className="btn btn-outline btn-sm" to={`/app/traceability?product=${product.id}`}>
                          <QrCode size={15} aria-hidden />
                          Batch QR
                        </Link>
                        {product.availability === 'available' ? (
                          <>
                            <Button size="sm" variant="outline" onClick={() => setAvailability(product, 'sold-out')}>
                              Sold out
                            </Button>
                            <Button size="sm" variant="outline" onClick={() => setAvailability(product, 'unavailable')}>
                              Pause
                            </Button>
                          </>
                        ) : (
                          <Button size="sm" variant="outline" onClick={() => setAvailability(product, 'available')}>
                            Relist
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="danger"
                          icon={<Trash2 size={15} aria-hidden />}
                          onClick={() => setDeleteTarget(product)}
                        >
                          Delete
                        </Button>
                      </div>
                    </>
                  }
                />
              )
            })}
          </div>
        )}
      </SectionCard>

      <SectionCard title="Search help" icon={<Search size={18} aria-hidden />}>
        <p className="hint" style={{ margin: 0 }}>
          Buyers search by product name. Use the local crop name and add a clear photo.
        </p>
      </SectionCard>

      {/* ---------------- Add / edit modal ---------------- */}
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing?.id ? `Edit ${editing.name}` : 'Add a product'}
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button form="product-form" type="submit" loading={saving}>
              {editing?.id ? 'Save changes' : 'Publish listing'}
            </Button>
          </>
        }
      >
        {editing ? (
          <form id="product-form" onSubmit={save} style={{ display: 'grid', gap: '0.9rem' }} noValidate>
            <FormGrid>
              <TextInput
                label="Product name"
                value={editing.name}
                onChange={(event) => setEditing({ ...editing, name: event.target.value })}
                list="crop-suggestions"
                required
              />
              <datalist id="crop-suggestions">
                {ALL_CROPS.map((crop) => (
                  <option key={crop} value={crop} />
                ))}
              </datalist>
              <Select
                label="Category"
                value={editing.category}
                onChange={(event) => setEditing({ ...editing, category: event.target.value as ProductCategory })}
                options={PRODUCT_CATEGORIES}
              />
              <TextInput
                label="Crop variety"
                value={editing.variety}
                onChange={(event) => setEditing({ ...editing, variety: event.target.value })}
                placeholder="e.g. PKM-1, CO-51, Local"
              />
              <Select
                label="Quality grade"
                value={editing.quality}
                onChange={(event) => setEditing({ ...editing, quality: event.target.value as QualityGrade })}
                options={QUALITY_GRADES}
              />
            </FormGrid>

            <FormGrid columns={3}>
              <TextInput
                label="Available quantity"
                type="number"
                min={0}
                step="0.1"
                value={editing.quantityAvailable || ''}
                onChange={(event) => setEditing({ ...editing, quantityAvailable: Number(event.target.value) })}
                required
              />
              <Select
                label="Unit"
                value={editing.unit}
                onChange={(event) => setEditing({ ...editing, unit: event.target.value as Unit })}
                options={UNITS}
              />
              <TextInput
                label="Expected price per unit (₹)"
                type="number"
                min={0}
                step="0.5"
                value={editing.expectedPrice || ''}
                onChange={(event) => setEditing({ ...editing, expectedPrice: Number(event.target.value) })}
                hint="Or check AI Fair Price first."
                required
              />
            </FormGrid>

            <FormGrid columns={3}>
              <TextInput
                label="Expected harvest date"
                type="date"
                value={editing.expectedHarvestDate}
                onChange={(event) => setEditing({ ...editing, expectedHarvestDate: event.target.value })}
              />
              <TextInput
                label="Actual harvest date"
                type="date"
                max={todayIso()}
                value={editing.actualHarvestDate}
                onChange={(event) => setEditing({ ...editing, actualHarvestDate: event.target.value })}
                hint="Leave blank until harvested."
              />
              <Select
                label="Availability"
                value={editing.availability}
                onChange={(event) =>
                  setEditing({ ...editing, availability: event.target.value as Product['availability'] })
                }
                options={[
                  { value: 'available', label: 'Available for orders' },
                  { value: 'sold-out', label: 'Sold out' },
                  { value: 'unavailable', label: 'Paused / hidden' },
                ]}
              />
            </FormGrid>

            <FormGrid>
              <TextInput
                label="Cultivation method"
                value={editing.cultivationMethod}
                onChange={(event) => setEditing({ ...editing, cultivationMethod: event.target.value })}
                placeholder="e.g. Conventional, SRI paddy, organic (transition)"
              />
              <TextInput
                label="Organic certification (if any)"
                value={editing.organicCertification}
                onChange={(event) => setEditing({ ...editing, organicCertification: event.target.value })}
                placeholder="Certifying body and certificate number"
                hint="Leave blank if not certified."
              />
            </FormGrid>

            <TextInput
              label="Farm / pickup location"
              value={editing.farmLocation}
              onChange={(event) => setEditing({ ...editing, farmLocation: event.target.value })}
            />

            <TextArea
              label="Description"
              value={editing.description}
              onChange={(event) => setEditing({ ...editing, description: event.target.value })}
              rows={3}
              placeholder="How it was grown, sort, packing."
            />

            <ImagePicker
              label="Product photos"
              urls={editing.images}
              onChange={(images) => setEditing({ ...editing, images })}
              folder="products"
              max={4}
              hint="Up to 4 photos, under 5 MB each."
            />

            {formError ? (
              <p role="alert" style={{ margin: 0, color: '#9a201c', fontWeight: 600, fontSize: '0.86rem' }}>
                {formError}
              </p>
            ) : null}
          </form>
        ) : null}
      </Modal>

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.name ?? 'this product'}?`}
        body="The listing is removed for good. Past orders keep their own copy, so your sales history is safe."
        confirmLabel="Delete listing"
        onConfirm={remove}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  )
}
