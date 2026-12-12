import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Info, Sparkles, TrendingUp } from 'lucide-react'
import { useApp } from '../../context/AppContext'
import {
  Badge,
  Button,
  EmptyState,
  InfoNote,
  LoadingBlock,
  PageHeader,
  SectionCard,
  Select,
  TextInput,
} from '../../components/ui'
import { Callout, FormGrid, SourceNote, StatCard } from '../../components/common'
import { TrendChart } from '../../components/common/charts'
import { useAsync } from '../../hooks/useAsync'
import { createDoc, listDocs } from '../../services/db'
import { computeFairPrice, baselineFor } from '../../services/pricing'
import { ALL_CROPS, DISTRICTS, STATES } from '../../data/geo'
import { formatMoney, formatMoneyPrecise, formatNumber, timeAgo } from '../../lib/format'
import { QUALITY_GRADES, UNITS, type PricePrediction, type QualityGrade, type Unit } from '../../types'

export function FairPrice() {
  const { uid, profile, toast } = useApp()

  const [crop, setCrop] = useState(profile?.mainCrops?.[0] ?? 'Tomato')
  const [state, setState] = useState(profile?.farmLocation?.state ?? 'Tamil Nadu')
  const [district, setDistrict] = useState(profile?.farmLocation?.district ?? 'Thanjavur')
  const [variety, setVariety] = useState('')
  const [quality, setQuality] = useState<QualityGrade>('Grade B')
  const [quantity, setQuantity] = useState(200)
  const [unit, setUnit] = useState<Unit>('kg')
  const [result, setResult] = useState<ReturnType<typeof computeFairPrice> | null>(null)
  const [saving, setSaving] = useState(false)

  const history = useAsync<PricePrediction[]>(async () => {
    if (!uid) return []
    return listDocs<PricePrediction>('pricePredictions', {
      where: [['farmerId', '==', uid]],
      orderBy: [['createdAt', 'desc']],
      limitTo: 8,
    })
  }, [uid])

  const districts = DISTRICTS[state] ?? []
  const modelUnit = baselineFor(crop).unit

  const run = () => {
    const next = computeFairPrice({ crop, district, state, quality, variety, quantity, unit })
    setResult(next)
  }

  const save = async () => {
    if (!result || !uid) return
    setSaving(true)
    try {
      await createDoc<PricePrediction>('pricePredictions', {
        ...result.prediction,
        id: result.prediction.id,
        farmerId: uid,
      })
      toast('Price check saved to your records.')
      history.reload()
    } catch (caught) {
      toast(caught instanceof Error ? caught.message : 'Could not save this price check.', 'error')
    } finally {
      setSaving(false)
    }
  }

  const chartRows = useMemo(() => {
    if (!result) return []
    return result.prediction.history.map((point) => ({
      label: point.label,
      price: point.price,
      forecast: point.kind === 'forecast' ? point.price : null,
    }))
  }, [result])

  const prediction = result?.prediction

  return (
    <>
      <PageHeader
        title="AI Fair Price"
        subtitle="A suggested selling range, with the reasoning. Indicative, not a live mandi quote."
        badge={<Badge tone="amber">Indicative model</Badge>}
      />

      <div className="gg-grid">
        <SectionCard title="What are you selling?" icon={<TrendingUp size={18} aria-hidden />}>
          <form
            onSubmit={(event) => {
              event.preventDefault()
              run()
            }}
            style={{ display: 'grid', gap: '0.85rem' }}
          >
            <TextInput
              label="Crop / product"
              value={crop}
              onChange={(event) => setCrop(event.target.value)}
              list="fair-price-crops"
              required
            />
            <datalist id="fair-price-crops">
              {ALL_CROPS.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>

            <FormGrid>
              <Select
                label="State"
                value={state}
                onChange={(event) => {
                  setState(event.target.value)
                  setDistrict('')
                }}
                options={STATES}
              />
              <Select
                label="District / market area"
                value={district}
                onChange={(event) => setDistrict(event.target.value)}
                options={districts}
                placeholder={districts.length ? 'Select district' : 'Select a state first'}
              />
            </FormGrid>

            <FormGrid>
              <Select
                label="Quality grade"
                value={quality}
                onChange={(event) => setQuality(event.target.value as QualityGrade)}
                options={QUALITY_GRADES}
                hint="Grading changes the price."
              />
              <TextInput
                label="Variety (optional)"
                value={variety}
                onChange={(event) => setVariety(event.target.value)}
                placeholder="e.g. PKM-1"
              />
            </FormGrid>

            <FormGrid>
              <TextInput
                label="Quantity you can sell"
                type="number"
                min={1}
                value={quantity}
                onChange={(event) => setQuantity(Number(event.target.value))}
                hint={`Model baseline unit for ${crop}: ${modelUnit}`}
              />
              <Select
                label="Unit"
                value={unit}
                onChange={(event) => setUnit(event.target.value as Unit)}
                options={UNITS}
              />
            </FormGrid>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <Button type="submit" icon={<Sparkles size={17} aria-hidden />}>
                Get fair price
              </Button>
              {prediction ? (
                <Button variant="outline" onClick={save} loading={saving}>
                  Save this check
                </Button>
              ) : null}
            </div>
          </form>
        </SectionCard>

        <SectionCard
          title="Recommendation"
          icon={<Info size={18} aria-hidden />}
          description={prediction ? `${prediction.crop} · ${prediction.variety || 'variety not specified'} · ${prediction.quality}` : 'Run a check to see the result.'}
        >
          {!prediction ? (
            <EmptyState
              title="No recommendation yet"
              body="Fill the form, then press “Get fair price”."
            />
          ) : (
            <div style={{ display: 'grid', gap: '0.85rem' }}>
              <div
                style={{
                  padding: '0.9rem 1rem',
                  borderRadius: 12,
                  background: 'var(--color-mint)',
                  border: '1px solid #cbe6d0',
                }}
              >
                <p style={{ margin: 0, fontSize: '0.78rem', fontWeight: 800, color: '#16612f' }}>
                  Recommended selling price
                </p>
                <p style={{ margin: '0.2rem 0 0', fontSize: '1.55rem', fontWeight: 800, letterSpacing: '-0.02em' }}>
                  {formatMoneyPrecise(prediction.recommendedPrice)} / {prediction.unit}
                </p>
                <p style={{ margin: '0.15rem 0 0', fontSize: '0.86rem', color: '#16612f' }}>
                  Likely range {formatMoneyPrecise(prediction.minPrice)} – {formatMoneyPrecise(prediction.maxPrice)} per{' '}
                  {prediction.unit}
                </p>
                <p style={{ margin: '0.15rem 0 0', fontSize: '0.86rem', color: '#16612f' }}>
                  Estimated value for {formatNumber(prediction.quantity)} {prediction.unit}:{' '}
                  <strong>{formatMoney(prediction.recommendedPrice * prediction.quantity)}</strong>
                </p>
              </div>

              <div className="gg-grid-stats" style={{ gap: '0.6rem' }}>
                <StatCard label="Reference market price" value={formatMoneyPrecise(prediction.baselineMarketPrice)} hint={`per ${prediction.unit}`} />
                <StatCard
                  label="Trend direction"
                  value={prediction.trendDirection === 'rising' ? 'Rising' : prediction.trendDirection === 'falling' ? 'Falling' : 'Stable'}
                  hint={`${prediction.trendPct > 0 ? '+' : ''}${prediction.trendPct}% over 12 weeks`}
                  tone={prediction.trendDirection === 'rising' ? 'green' : prediction.trendDirection === 'falling' ? 'red' : 'blue'}
                />
                <StatCard
                  label="Model confidence"
                  value={`${prediction.confidencePct}%`}
                  hint="Model confidence, not a price guarantee"
                  tone="amber"
                />
              </div>

              {!result?.isKnownCrop ? (
                <InfoNote tone="warn" title="Crop not in the model baseline">
                  “{prediction.crop}” is not one of the crops the model has a published baseline for, so this figure is a
                  deliberately conservative placeholder. Confirm the price at your local market before listing.
                </InfoNote>
              ) : null}

              <Callout title="Why this price" tone="info">
                <p style={{ margin: 0 }}>{prediction.explanation}</p>
              </Callout>

              <div>
                <p style={{ margin: '0 0 0.3rem', fontWeight: 800, fontSize: '0.88rem' }}>What moved the number</p>
                <div className="table-wrap">
                  <table className="gg">
                    <thead>
                      <tr>
                        <th>Factor</th>
                        <th>Value</th>
                        <th>Effect</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result?.factors.map((factor) => (
                        <tr key={factor.label}>
                          <td>{factor.label}</td>
                          <td>{factor.value}</td>
                          <td>{factor.effect}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <SourceNote source={prediction.dataSource} at={prediction.createdAt} />
              <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--color-muted)' }}>
                {prediction.isIndicative
                  ? 'Labelled indicative: this is a model estimate. Ask at your local market yard before agreeing a price.'
                  : 'Model output from a connected market-data feed.'}
              </p>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Link className="btn btn-primary btn-sm" to="/app/products?new=1">
                  List this crop
                </Link>
                <Link className="btn btn-outline btn-sm" to="/app/demand">
                  Check demand for it
                </Link>
              </div>
            </div>
          )}
        </SectionCard>
      </div>

      {prediction ? (
        <div className="gg-grid-panels" style={{ marginTop: '1rem' }}>
          <SectionCard
            title="Price movement (12 weeks back, 3 weeks ahead)"
            description="Seasonal baseline; the dashed tail is the projection."
          >
            <TrendChart
              rows={chartRows}
              xKey="label"
              currency
              series={[
                { key: 'price', label: 'Derived price', color: '#1b7237' },
                { key: 'forecast', label: 'Projected', color: '#a1720a', dashed: true },
              ]}
              label={`Derived weekly price series for ${prediction.crop}`}
            />
          </SectionCard>

          <SectionCard title="Nearby market comparison" description="Indicative prices near your district.">
            <div className="table-wrap">
              <table className="gg">
                <thead>
                  <tr>
                    <th>Market</th>
                    <th>Distance</th>
                    <th>Modal price</th>
                    <th>Transport break-even</th>
                  </tr>
                </thead>
                <tbody>
                  {prediction.nearbyMarkets.map((market) => {
                    const gain = market.modalPrice - prediction.recommendedPrice
                    return (
                      <tr key={market.market}>
                        <td>{market.market}</td>
                        <td>{market.distanceKm} km</td>
                        <td>{formatMoneyPrecise(market.modalPrice)}</td>
                        <td>
                          {gain > 0 ? (
                            <span style={{ color: '#16612f', fontWeight: 600 }}>+{formatMoneyPrecise(gain)} before transport</span>
                          ) : (
                            <span style={{ color: '#9a201c', fontWeight: 600 }}>{formatMoneyPrecise(gain)} vs local</span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <p className="hint" style={{ marginTop: 6 }}>
              A higher price far away is often eaten by transport. Compare before you move the lot.
            </p>
          </SectionCard>
        </div>
      ) : null}

      <div style={{ marginTop: '1rem' }}>
        <SectionCard title="Recent price checks" description="Saved so you can compare across the season.">
          {history.loading ? (
            <LoadingBlock label="Loading your saved checks…" />
          ) : (history.data?.length ?? 0) === 0 ? (
            <EmptyState title="No saved checks yet" body="Saved checks show here with date and range." />
          ) : (
            <div className="table-wrap">
              <table className="gg">
                <thead>
                  <tr>
                    <th>Crop</th>
                    <th>Quality</th>
                    <th>Recommended</th>
                    <th>Range</th>
                    <th>District</th>
                    <th>When</th>
                  </tr>
                </thead>
                <tbody>
                  {history.data?.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <strong>{row.crop}</strong>
                        {row.variety ? ` · ${row.variety}` : ''}
                      </td>
                      <td>{row.quality}</td>
                      <td>{formatMoney(row.recommendedPrice)}</td>
                      <td>
                        {formatMoney(row.minPrice)} – {formatMoney(row.maxPrice)}
                      </td>
                      <td>{row.district}</td>
                      <td>{timeAgo(row.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
      </div>
    </>
  )
}
