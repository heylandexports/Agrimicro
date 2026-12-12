import { useMemo, useState } from 'react'
import { BarChart3, RefreshCw, Save, Sprout } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import {
  Badge,
  Button,
  EmptyState,
  ErrorBlock,
  InfoNote,
  LoadingBlock,
  PageHeader,
  SearchInput,
  SectionCard,
} from '../../components/ui'
import { Callout, SourceNote, StatCard } from '../../components/common'
import { BarsChart, TrendChart } from '../../components/common/charts'
import { useAsync } from '../../hooks/useAsync'
import { createDoc, listDocs } from '../../services/db'
import { buildForecast } from '../../services/demand'
import { formatNumber, timeAgo } from '../../lib/format'
import type { DemandForecast, Order } from '../../types'

export function Demand() {
  const { uid, profile, toast } = useApp()
  const [weekOffset, setWeekOffset] = useState(0)
  const [search, setSearch] = useState('')
  const [saving, setSaving] = useState(false)

  const ordersState = useAsync<Order[]>(async () => {
    if (!uid) return []
    return listDocs<Order>('orders', { where: [['farmerId', '==', uid]] })
  }, [uid])

  const orders = ordersState.data ?? []

  const forecast = useMemo<DemandForecast | null>(() => {
    if (!uid) return null
    const weekKey = Math.floor(Date.now() / (7 * 86_400_000)) + weekOffset
    return buildForecast({
      farmerId: uid,
      district: profile?.farmLocation?.district ?? '',
      orders,
      mainCrops: profile?.mainCrops ?? [],
      weekKey,
    })
  }, [orders, profile?.farmLocation?.district, profile?.mainCrops, uid, weekOffset])

  const rows = useMemo(() => {
    if (!forecast) return []
    if (!search.trim()) return forecast.rows
    const needle = search.trim().toLowerCase()
    return forecast.rows.filter(
      (row) => row.crop.toLowerCase().includes(needle) || row.targetMarket.toLowerCase().includes(needle),
    )
  }, [forecast, search])

  const historyRows = useMemo(
    () =>
      (forecast?.history ?? []).map((point) => ({
        label: point.label,
        demand: point.predicted ? null : point.demand,
        predicted: point.predicted,
      })),
    [forecast],
  )

  const demandVsSupply = useMemo(
    () =>
      (forecast?.rows ?? []).map((row) => ({
        crop: row.crop,
        demand: row.expectedDemandQuintal,
        supply: row.supplyQuintals,
      })),
    [forecast],
  )

  const cityRows = useMemo(
    () => (forecast?.cityWise ?? []).map((city) => ({ city: city.city, demand: city.demand })),
    [forecast],
  )

  const totalExpected = (forecast?.rows ?? []).reduce((sum, row) => sum + row.expectedDemandQuintal, 0)
  const gapRows = (forecast?.rows ?? []).filter((row) => row.growthPct > 8)
  const lowReliability = (forecast?.rows ?? []).filter((row) => row.reliability === 'low')

  const save = async () => {
    if (!forecast) return
    setSaving(true)
    try {
      await createDoc<DemandForecast>('demandPredictions', forecast)
      toast('Forecast saved to your records.')
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not save the forecast.', 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <PageHeader
        title="Demand Forecast"
        subtitle="Which crops nearby cities may need."
        badge={<Badge tone="amber">Indicative forecast</Badge>}
        actions={
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <Button variant="outline" icon={<RefreshCw size={16} aria-hidden />} onClick={() => setWeekOffset((value) => value + 1)}>
              Next week view
            </Button>
            <Button icon={<Save size={16} aria-hidden />} onClick={save} loading={saving}>
              Save forecast
            </Button>
          </div>
        }
      />

      {ordersState.loading ? (
        <LoadingBlock label="Reading your order history…" />
      ) : ordersState.error ? (
        <ErrorBlock message={ordersState.error} onRetry={ordersState.reload} />
      ) : !forecast ? (
        <EmptyState title="Sign in to see demand" body="Demand rows are tied to your farmer account and district." />
      ) : (
        <>
          {weekOffset > 0 ? (
            <div style={{ marginBottom: '0.9rem' }}>
              <InfoNote tone="info" title={`Previewing ${weekOffset} week${weekOffset > 1 ? 's' : ''} ahead`}>
                Later weeks lean on seasonality — read them as a direction, not a target.{' '}
                <button
                  type="button"
                  onClick={() => setWeekOffset(0)}
                  style={{ border: 'none', background: 'none', padding: 0, color: 'inherit', fontWeight: 700, textDecoration: 'underline', cursor: 'pointer' }}
                >
                  Back to this week
                </button>
              </InfoNote>
            </div>
          ) : null}

          <div className="gg-grid-stats" style={{ marginBottom: '1rem' }}>
            <StatCard label="District" value={forecast.district || 'Not set'} hint="From your farm profile" />
            <StatCard label="Expected demand" value={`${formatNumber(totalExpected)} qt`} hint="All crops in this view" tone="blue" />
            <StatCard label="Demand gaps" value={formatNumber(gapRows.length)} hint="Crops where demand exceeds supply" tone="green" />
            <StatCard
              label="Low reliability rows"
              value={formatNumber(lowReliability.length)}
              hint="No order history behind them yet"
              tone="amber"
            />
          </div>

          <div className="gg-grid-panels">
            <SectionCard title="Demand trend and next three weeks" icon={<BarChart3 size={18} aria-hidden />}>
              <TrendChart
                rows={historyRows}
                xKey="label"
                series={[
                  { key: 'demand', label: 'Actual demand', color: '#1b7237' },
                  { key: 'predicted', label: 'Predicted', color: '#a1720a', dashed: true },
                ]}
                label="Historical demand with a three week projection"
              />
            </SectionCard>

            <SectionCard title="Demand vs available supply" description="Quintals by crop.">
              <BarsChart
                rows={demandVsSupply}
                xKey="crop"
                series={[
                  { key: 'demand', label: 'Expected demand', color: '#1b7237' },
                  { key: 'supply', label: 'Est. supply', color: '#a1720a' },
                ]}
                label="Expected demand compared with estimated supply per crop"
              />
            </SectionCard>

            <SectionCard title="City-wise demand" description="Where your produce may go.">
              <BarsChart
                rows={cityRows}
                xKey="city"
                series={[{ key: 'demand', label: 'Demand (qt)', color: '#65a765' }]}
                label="Estimated demand by city"
              />
            </SectionCard>

            <SectionCard title="What the model suggests" icon={<Sprout size={18} aria-hidden />}>
              <div style={{ display: 'grid', gap: '0.6rem' }}>
                {forecast.suggestions.map((suggestion) => (
                  <Callout key={suggestion.slice(0, 24)} title="Suggestion" tone="success">
                    {suggestion}
                  </Callout>
                ))}
              </div>
            </SectionCard>
          </div>

          <div style={{ marginTop: '1rem' }}>
            <SectionCard
              title="Demand by crop and market"
              description="Each row says how it was built."
              actions={<SearchInput value={search} onChange={setSearch} placeholder="Search crop or city" />}
            >
              {rows.length === 0 ? (
                <EmptyState title="No rows match that search" body="Try a crop name such as Tomato, Paddy or Banana, or a city." />
              ) : (
                <div className="table-wrap">
                  <table className="gg">
                    <thead>
                      <tr>
                        <th>Crop</th>
                        <th>Target market</th>
                        <th>Period</th>
                        <th>Expected demand</th>
                        <th>Est. supply</th>
                        <th>Gap</th>
                        <th>Reliability</th>
                        <th>Basis</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row) => (
                        <tr key={`${row.crop}_${row.targetMarket}`}>
                          <td>
                            <strong>{row.crop}</strong>
                          </td>
                          <td>{row.targetMarket}</td>
                          <td>{row.forecastPeriod}</td>
                          <td>{formatNumber(row.expectedDemandQuintal)} qt</td>
                          <td>{formatNumber(row.supplyQuintals)} qt</td>
                          <td style={{ color: row.growthPct > 0 ? '#16612f' : '#9a201c', fontWeight: 700 }}>
                            {row.growthPct > 0 ? '+' : ''}
                            {row.growthPct}%
                          </td>
                          <td>
                            <Badge tone={row.reliability === 'high' ? 'green' : row.reliability === 'medium' ? 'blue' : 'amber'}>
                              {row.reliability}
                            </Badge>
                          </td>
                          <td style={{ maxWidth: 320, fontSize: '0.8rem', color: 'var(--color-muted)' }}>{row.basis}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <SourceNote source={forecast.dataSource} at={forecast.generatedAt} />
              <p style={{ margin: '0.4rem 0 0', fontSize: '0.78rem', color: 'var(--color-muted)' }}>
                {forecast.isIndicative
                  ? 'Indicative: no live buyer-procurement feed is connected. The forecast becomes meaningfully better as you deliver more orders.'
                  : 'Forecast from a connected procurement feed.'}
              </p>
            </SectionCard>
          </div>
        </>
      )}
    </>
  )
}
