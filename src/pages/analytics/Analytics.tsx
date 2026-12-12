import { useMemo, useState } from 'react'
import { BarChart3, Download, Printer, Wallet } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import {
  Button,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  PageHeader,
  SectionCard,
  Select,
} from '../../components/ui'
import { StatCard } from '../../components/common'
import { BarsChart, PieBreakdown, TrendChart } from '../../components/common/charts'
import { useAsync } from '../../hooks/useAsync'
import { listDocs } from '../../services/db'
import { downloadCsv } from '../../lib/csv'
import { formatDate, formatMoney, formatNumber, pct } from '../../lib/format'
import type { Order, PricePrediction, Product } from '../../types'

type RangeId = '30' | '90' | '365' | 'all'

const RANGE_LABEL: Record<RangeId, string> = {
  '30': 'Last 30 days',
  '90': 'Last 90 days',
  '365': 'Last 12 months',
  all: 'All time',
}

export function Analytics() {
  const { uid, toast } = useApp()
  const [range, setRange] = useState<RangeId>('90')
  const [productId, setProductId] = useState('')

  const state = useAsync(async () => {
    if (!uid) return { orders: [] as Order[], products: [] as Product[], predictions: [] as PricePrediction[] }
    const [orders, products, predictions] = await Promise.all([
      listDocs<Order>('orders', { where: [['farmerId', '==', uid]], orderBy: [['createdAt', 'desc']] }),
      listDocs<Product>('products', { where: [['farmerId', '==', uid]] }),
      listDocs<PricePrediction>('pricePredictions', { where: [['farmerId', '==', uid]], orderBy: [['createdAt', 'desc']], limitTo: 12 }),
    ])
    return { orders, products, predictions }
  }, [uid])

  const orders = state.data?.orders ?? []
  const products = state.data?.products ?? []
  const predictions = state.data?.predictions ?? []

  const filtered = useMemo(() => {
    const cutoff = range === 'all' ? 0 : Date.now() - Number(range) * 86_400_000
    return orders.filter((order) => {
      if (order.createdAt < cutoff) return false
      if (productId && order.productId !== productId) return false
      return true
    })
  }, [orders, productId, range])

  const delivered = filtered.filter((order) => order.status === 'delivered')
  const cancelled = filtered.filter((order) => order.status === 'cancelled')
  const open = filtered.filter((order) => !['delivered', 'cancelled'].includes(order.status))
  const revenue = delivered.reduce((sum, order) => sum + order.goodsAmount, 0)
  const pendingPayment = delivered
    .filter((order) => order.paymentStatus !== 'paid')
    .reduce((sum, order) => sum + order.totalAmount, 0)
  const transportCost = delivered.reduce((sum, order) => sum + order.transportCharge, 0)
  const averageOrder = delivered.length ? revenue / delivered.length : 0

  const monthly = useMemo(() => {
    const rows: Array<{ month: string; earnings: number; orders: number }> = []
    for (let index = 5; index >= 0; index -= 1) {
      const date = new Date()
      date.setDate(1)
      date.setMonth(date.getMonth() - index)
      const start = date.getTime()
      const end = new Date(date.getFullYear(), date.getMonth() + 1, 1).getTime()
      const inMonth = filtered.filter((order) => order.createdAt >= start && order.createdAt < end)
      const earned = inMonth
        .filter((order) => order.status === 'delivered')
        .reduce((sum, order) => sum + order.goodsAmount, 0)
      rows.push({
        month: date.toLocaleDateString('en-IN', { month: 'short' }),
        earnings: earned,
        orders: inMonth.length,
      })
    }
    return rows
  }, [filtered])

  const productMix = useMemo(() => {
    const totals = new Map<string, number>()
    for (const order of delivered) {
      totals.set(order.productName, (totals.get(order.productName) ?? 0) + order.quantity)
    }
    return Array.from(totals.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6)
  }, [delivered])

  const deliveryPerformance = useMemo(
    () => [
      { name: 'Delivered', value: delivered.length },
      { name: 'In progress', value: open.length },
      { name: 'Cancelled', value: cancelled.length },
    ].filter((row) => row.value > 0),
    [cancelled.length, delivered.length, open.length],
  )

  const exportOrders = () => {
    if (!filtered.length) {
      toast('There is nothing to export for this filter.', 'error')
      return
    }
    downloadCsv(
      `agrigrow-orders-${range}.csv`,
      filtered.map((order) => ({
        order_number: order.orderNumber,
        product: order.productName,
        quantity: order.quantity,
        unit: order.unit,
        price_per_unit: order.pricePerUnit,
        goods_amount: order.goodsAmount,
        transport_charge: order.transportCharge,
        total_amount: order.totalAmount,
        buyer: order.buyer.name,
        buyer_type: order.buyer.type,
        status: order.status,
        payment_status: order.paymentStatus,
        created: formatDate(order.createdAt),
      })),
    )
    toast('CSV downloaded.')
  }

  const exportProducts = () => {
    if (!products.length) {
      toast('No products to export.', 'error')
      return
    }
    downloadCsv(
      'agrigrow-products.csv',
      products.map((product) => ({
        code: product.productCode,
        name: product.name,
        category: product.category,
        variety: product.variety,
        quantity_available: product.quantityAvailable,
        unit: product.unit,
        expected_price: product.expectedPrice,
        quality: product.quality,
        availability: product.availability,
        sold_quantity: product.soldQuantity,
      })),
    )
    toast('Product list downloaded.')
  }

  return (
    <>
      <PageHeader
        title="Analytics & Reports"
        subtitle="Your sales, earnings and delivery record."
        actions={
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <Button variant="outline" size="sm" icon={<Download size={15} aria-hidden />} onClick={exportOrders}>
              Orders CSV
            </Button>
            <Button variant="outline" size="sm" icon={<Download size={15} aria-hidden />} onClick={exportProducts}>
              Products CSV
            </Button>
            <Button size="sm" icon={<Printer size={15} aria-hidden />} onClick={() => window.print()}>
              Print / PDF
            </Button>
          </div>
        }
      />

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: '1rem' }}>
        <label className="field" style={{ minWidth: 190 }}>
          <span className="label">Report period</span>
          <select className="select" value={range} onChange={(event) => setRange(event.target.value as RangeId)}>
            {(Object.keys(RANGE_LABEL) as RangeId[]).map((key) => (
              <option key={key} value={key}>
                {RANGE_LABEL[key]}
              </option>
            ))}
          </select>
        </label>
        <label className="field" style={{ minWidth: 220 }}>
          <span className="label">Product</span>
          <select className="select" value={productId} onChange={(event) => setProductId(event.target.value)}>
            <option value="">All products</option>
            {products.map((product) => (
              <option key={product.id} value={product.id}>
                {product.name} ({product.productCode})
              </option>
            ))}
          </select>
        </label>
      </div>

      {state.loading ? (
        <LoadingBlock label="Crunching your order records…" />
      ) : state.error ? (
        <ErrorBlock message={state.error} onRetry={state.reload} />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No orders in this period"
          body="Change the period or filter."
          icon={<BarChart3 size={20} />}
        />
      ) : (
        <>
          <div className="gg-grid-stats">
            <StatCard label="Sales (goods value)" value={formatMoney(revenue)} icon={<Wallet size={18} />} tone="green" />
            <StatCard label="Delivered orders" value={formatNumber(delivered.length)} tone="blue" hint={`${pct(delivered.length, filtered.length)}% of orders`} />
            <StatCard label="Average order value" value={formatMoney(averageOrder)} />
            <StatCard label="Pending payments" value={formatMoney(pendingPayment)} tone="amber" />
            <StatCard label="Transport paid" value={formatMoney(transportCost)} tone="amber" hint="Shown separately from produce value" />
            <StatCard label="Cancelled" value={formatNumber(cancelled.length)} tone="red" />
          </div>

          <div className="gg-grid-panels" style={{ marginTop: '1rem' }}>
            <SectionCard title="Monthly earnings" description="Delivered orders, last 6 months.">
              <BarsChart
                rows={monthly}
                xKey="month"
                series={[{ key: 'earnings', label: 'Earnings', color: '#1b7237' }]}
                currency
                label="Monthly earnings over the last six months"
              />
            </SectionCard>

            <SectionCard title="Order volume" description="Orders received per month.">
              <TrendChart
                rows={monthly}
                xKey="month"
                series={[{ key: 'orders', label: 'Orders', color: '#65a765' }]}
                label="Order volume per month"
              />
            </SectionCard>

            <SectionCard title="Product-wise sales" description="Delivered kg by product.">
              {productMix.length ? (
                <PieBreakdown rows={productMix} label="Delivered quantity by product" />
              ) : (
                <p className="hint" style={{ margin: 0 }}>No delivered orders in this period yet.</p>
              )}
            </SectionCard>

            <SectionCard title="Delivery performance" description="How orders ended.">
              {deliveryPerformance.length ? (
                <PieBreakdown rows={deliveryPerformance} label="Order outcome breakdown" />
              ) : (
                <p className="hint" style={{ margin: 0 }}>Nothing to show.</p>
              )}
              <p className="hint" style={{ marginTop: 6 }}>
                Delivery rate {pct(delivered.length, filtered.length)}% · cancellation rate {pct(cancelled.length, filtered.length)}%
              </p>
            </SectionCard>
          </div>

          <div className="gg-grid-panels" style={{ marginTop: '1rem' }}>
            <SectionCard title="Price comparison" description="Your saved price checks, newest first.">
              {predictions.length === 0 ? (
                <p className="hint" style={{ margin: 0 }}>No saved price checks yet.</p>
              ) : (
                <div className="table-wrap">
                  <table className="gg">
                    <thead>
                      <tr>
                        <th>Crop</th>
                        <th>Recommended</th>
                        <th>Range</th>
                        <th>Checked</th>
                      </tr>
                    </thead>
                    <tbody>
                      {predictions.map((row) => (
                        <tr key={row.id}>
                          <td>{row.crop}</td>
                          <td>{formatMoney(row.recommendedPrice)}</td>
                          <td>
                            {formatMoney(row.minPrice)} – {formatMoney(row.maxPrice)}
                          </td>
                          <td>{formatDate(row.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </SectionCard>

            <SectionCard title="Order ledger" description="Every order in this filter.">
              <div className="table-wrap">
                <table className="gg">
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Product</th>
                      <th>Qty</th>
                      <th>Goods</th>
                      <th>Transport</th>
                      <th>Status</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filtered.slice(0, 20).map((order) => (
                      <tr key={order.id}>
                        <td>{order.orderNumber}</td>
                        <td>{order.productName}</td>
                        <td>
                          {formatNumber(order.quantity)} {order.unit}
                        </td>
                        <td>{formatMoney(order.goodsAmount)}</td>
                        <td>{formatMoney(order.transportCharge)}</td>
                        <td>{order.status.replace(/-/g, ' ')}</td>
                        <td>{formatDate(order.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {filtered.length > 20 ? (
                <p className="hint" style={{ marginTop: 6 }}>
                  Showing the 20 most recent of {filtered.length} orders. Export the CSV for the complete set.
                </p>
              ) : null}
            </SectionCard>
          </div>
        </>
      )}

      <div style={{ marginTop: '1rem' }}>
        <Select
          label="Report period (mirrors the filter above)"
          value={range}
          onChange={(event) => setRange(event.target.value as RangeId)}
          options={(Object.keys(RANGE_LABEL) as RangeId[]).map((key) => ({ value: key, label: RANGE_LABEL[key] }))}
          hint="Print or save as PDF after choosing a period."
        />
      </div>
    </>
  )
}
