import { useMemo } from 'react'
import { Database, Download, FileText, Package, Receipt, ShieldCheck } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import { Button, EmptyState, ErrorBlock, InfoNote, LoadingBlock, PageHeader, SectionCard } from '../../components/ui'
import { Callout } from '../../components/common'
import { useAsync } from '../../hooks/useAsync'
import { listDocs } from '../../services/db'
import { downloadCsv } from '../../lib/csv'
import { formatNumber } from '../../lib/format'
import type { FarmerProfile, Order, Product } from '../../types'

const PRODUCT_FIELDS = [
  'productCode',
  'name',
  'category',
  'variety',
  'quantityAvailable',
  'unit',
  'expectedPrice',
  'quality',
  'availability',
  'expectedHarvestDate',
  'actualHarvestDate',
  'cultivationMethod',
  'organicCertification',
  'farmLocation',
  'description',
] as const

const ORDER_COLUMNS = [
  'orderNumber',
  'createdAt',
  'productName',
  'quantity',
  'unit',
  'pricePerUnit',
  'goodsAmount',
  'transportCharge',
  'totalAmount',
  'paymentStatus',
  'status',
  'buyerName',
  'buyerType',
  'deliveryAddress',
]

function iso(value: number): string {
  return new Date(value).toISOString().slice(0, 10)
}

function downloadJson(filename: string, payload: unknown): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename.endsWith('.json') ? filename : `${filename}.json`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

/**
 * Client-side export of the farmer's own records. Reads through the service
 * layer, so it works identically against Firestore and the demo store.
 */
export function ExportRecords() {
  const { uid, profile, user, toast } = useApp()

  const state = useAsync<{ products: Product[]; orders: Order[] }>(async () => {
    if (!uid) return { products: [], orders: [] }
    const [products, orders] = await Promise.all([
      listDocs<Product>('products', { where: [['farmerId', '==', uid]], orderBy: [['createdAt', 'desc']] }),
      listDocs<Order>('orders', { where: [['farmerId', '==', uid]], orderBy: [['createdAt', 'desc']] }),
    ])
    return { products, orders }
  }, [uid])

  const products = state.data?.products ?? []
  const orders = state.data?.orders ?? []

  const stamp = useMemo(() => new Date().toISOString().slice(0, 10), [])

  const exportProducts = () => {
    const rows = products.map((product) => ({
      productCode: product.productCode,
      name: product.name,
      category: product.category,
      variety: product.variety,
      quantityAvailable: product.quantityAvailable,
      unit: product.unit,
      expectedPrice: product.expectedPrice,
      quality: product.quality,
      availability: product.availability,
      expectedHarvestDate: product.expectedHarvestDate,
      actualHarvestDate: product.actualHarvestDate,
      cultivationMethod: product.cultivationMethod,
      organicCertification: product.organicCertification,
      farmLocation: product.farmLocation,
      description: product.description,
    }))
    downloadCsv(`agrigrow-products-${stamp}`, rows, [...PRODUCT_FIELDS])
    toast(`${formatNumber(products.length)} products exported as CSV.`)
  }

  const exportOrders = () => {
    downloadCsv(
      `agrigrow-orders-${stamp}`,
      orders.map((order) => ({
        orderNumber: order.orderNumber,
        createdAt: iso(order.createdAt),
        productName: order.productName,
        quantity: order.quantity,
        unit: order.unit,
        pricePerUnit: order.pricePerUnit,
        goodsAmount: order.goodsAmount,
        transportCharge: order.transportCharge,
        totalAmount: order.totalAmount,
        paymentStatus: order.paymentStatus,
        status: order.status,
        buyerName: order.buyer.name,
        buyerType: order.buyer.type,
        deliveryAddress: order.deliveryAddress,
      })),
      ORDER_COLUMNS,
    )
    toast(`${formatNumber(orders.length)} orders exported as CSV.`)
  }

  const exportBackup = () => {
    // Bank details are deliberately left out of the download.
    const safeProfile: Omit<FarmerProfile, 'bankDetails'> & { bankDetails: null } = {
      ...(profile as FarmerProfile),
      bankDetails: null,
    }
    downloadJson(`agrigrow-backup-${stamp}`, {
      exportedAt: new Date().toISOString(),
      farmer: {
        uid,
        farmerId: profile?.farmerId || user?.farmerId || '',
        name: profile?.fullName || user?.fullName || '',
      },
      profile: profile ? safeProfile : null,
      products,
      orders,
    })
    toast('Full record backup downloaded.')
  }

  const rows = [
    {
      icon: <Package size={18} aria-hidden />,
      title: 'Products',
      body: 'Listings with quantity, price, grade and availability.',
      count: products.length,
      label: 'products',
      onExport: exportProducts,
      disabled: products.length === 0,
    },
    {
      icon: <Receipt size={18} aria-hidden />,
      title: 'Orders',
      body: 'Orders with buyer, amounts and payment status.',
      count: orders.length,
      label: 'orders',
      onExport: exportOrders,
      disabled: orders.length === 0,
    },
  ]

  if (state.loading) {
    return (
      <>
        <PageHeader title="Export" subtitle="Download your own records." />
        <LoadingBlock label="Collecting your records…" />
      </>
    )
  }

  if (state.error) {
    return (
      <>
        <PageHeader title="Export" subtitle="Download your own records." />
        <ErrorBlock message={state.error} onRetry={state.reload} />
      </>
    )
  }

  return (
    <>
      <PageHeader
        title="Export"
        subtitle="Download your own records."
        badge={<span className="badge badge-green">Your records only</span>}
      />

      <SectionCard title="Downloads" icon={<Download size={18} aria-hidden />}>
        <div style={{ display: 'grid', gap: '0.75rem' }}>
          {rows.map((row) => (
            <div
              key={row.title}
              className="card-flat"
              style={{
                padding: '0.85rem 0.95rem',
                display: 'flex',
                flexWrap: 'wrap',
                gap: '0.75rem',
                alignItems: 'center',
              }}
            >
              <span
                aria-hidden
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 12,
                  display: 'grid',
                  placeItems: 'center',
                  background: 'var(--color-mint)',
                  color: 'var(--color-primary-ink)',
                  flexShrink: 0,
                }}
              >
                {row.icon}
              </span>
              <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                <p style={{ margin: 0, fontWeight: 700, fontSize: '0.95rem' }}>
                  {row.title}{' '}
                  <span className="badge badge-grey" style={{ marginLeft: 4 }}>
                    {formatNumber(row.count)} {row.label}
                  </span>
                </p>
                <p style={{ margin: '0.15rem 0 0', fontSize: '0.82rem', color: 'var(--color-muted)' }}>{row.body}</p>
              </div>
              <Button
                variant="outline"
                size="sm"
                icon={<Download size={15} aria-hidden />}
                onClick={row.onExport}
                disabled={row.disabled}
              >
                Download CSV
              </Button>
            </div>
          ))}

          <div
            className="card-flat"
            style={{ padding: '0.85rem 0.95rem', display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center' }}
          >
            <span
              aria-hidden
              style={{
                width: 40,
                height: 40,
                borderRadius: 12,
                display: 'grid',
                placeItems: 'center',
                background: 'var(--color-mint)',
                color: 'var(--color-primary-ink)',
                flexShrink: 0,
              }}
            >
              <Database size={18} />
            </span>
            <div style={{ flex: '1 1 220px', minWidth: 0 }}>
              <p style={{ margin: 0, fontWeight: 700, fontSize: '0.95rem' }}>Full backup (JSON)</p>
              <p style={{ margin: '0.15rem 0 0', fontSize: '0.82rem', color: 'var(--color-muted)' }}>
                Profile, listings and orders in one file. No bank details.
              </p>
            </div>
            <Button variant="outline" size="sm" icon={<FileText size={15} aria-hidden />} onClick={exportBackup}>
              Download JSON
            </Button>
          </div>
        </div>

        {products.length === 0 && orders.length === 0 ? (
          <div style={{ marginTop: '0.9rem' }}>
            <EmptyState
              title="Nothing to export yet"
              body="Add a product first."
              icon={<Package size={20} />}
            />
          </div>
        ) : null}
      </SectionCard>

      <div style={{ marginTop: '1rem', display: 'grid', gap: '0.75rem' }}>
        <InfoNote tone="info" title="Where the numbers come from">
          Read live from your records. Made in your browser — nothing is uploaded.
        </InfoNote>
        <Callout title="Opening the CSV" tone="info">
          Files open correctly in Excel with ₹ and Tamil text. If columns merge, choose comma as the delimiter.
        </Callout>
        <p className="hint" style={{ display: 'flex', alignItems: 'center', gap: 6, margin: 0 }}>
          <ShieldCheck size={14} aria-hidden />
          Only your own records (Farmer ID {profile?.farmerId || user?.farmerId || 'pending'}).
        </p>
      </div>
    </>
  )
}
