import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { CloudRain, CloudSun, Droplets, MapPin, RefreshCw, Sunrise, Sunset, Thermometer, Wind } from 'lucide-react'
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
  Select,
} from '../../components/ui'
import { Callout, SourceNote, StatCard } from '../../components/common'
import { useAsync } from '../../hooks/useAsync'
import { setDocById } from '../../services/db'
import { buildFarmingAdvice, deriveAlerts, fetchWeather, geocodePlace } from '../../services/weather'
import { DISTRICTS, STATES } from '../../data/geo'
import { formatDateTime, todayIso } from '../../lib/format'
import type { WeatherAlert, WeatherSnapshot } from '../../types'

export function Weather() {
  const { profile, toast } = useApp()

  const [state, setState] = useState(profile?.farmLocation?.state ?? 'Tamil Nadu')
  const [district, setDistrict] = useState(profile?.farmLocation?.district ?? 'Thanjavur')
  const [village, setVillage] = useState(profile?.farmLocation?.village ?? '')
  const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null)
  const [locating, setLocating] = useState(false)
  const [savedAlertIds, setSavedAlertIds] = useState<string[]>([])

  const districts = DISTRICTS[state] ?? []

  const weather = useAsync<WeatherSnapshot>(async () => {
    if (!district) throw new Error('Choose a district to load its forecast.')
    const place = await geocodePlace(village, district, state, coords ?? undefined)
    return fetchWeather(place)
  }, [district, state, village, coords?.latitude, coords?.longitude])

  const alerts = useMemo(() => (weather.data ? deriveAlerts(weather.data) : []), [weather.data])
  const advice = useMemo(
    () => (weather.data ? buildFarmingAdvice(weather.data, profile?.mainCrops ?? []) : []),
    [weather.data, profile?.mainCrops],
  )

  // Persist the alert set once per day per district so the Notifications page and
  // admin console have a record — clearly attributed to the rule engine.
  useEffect(() => {
    if (!alerts.length) return
    const day = todayIso()
    const rows = alerts
      .map<WeatherAlert>((alert) => ({
        ...alert,
        id: `wa_${alert.district}_${alert.type.replace(/\s/g, '')}_${day}`,
      }))
      .filter((alert) => !savedAlertIds.includes(alert.id))
    if (!rows.length) return
    setSavedAlertIds((current) => [...current, ...rows.map((alert) => alert.id)])
    void (async () => {
      try {
        for (const row of rows) await setDocById<WeatherAlert>('weatherAlerts', row.id, row)
      } catch {
        // Persisting an alert must never break the forecast screen.
      }
    })()
  }, [alerts, savedAlertIds])

  const requestLocation = () => {
    if (!('geolocation' in navigator)) {
      toast('This browser cannot share a location. The district forecast is used instead.', 'error')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        setCoords({ latitude: position.coords.latitude, longitude: position.coords.longitude })
        setLocating(false)
        toast('Using your current location for a more precise forecast.')
      },
      (error) => {
        setLocating(false)
        toast(
          error.code === error.PERMISSION_DENIED
            ? 'Location permission was denied. Using your registered district instead.'
            : 'Could not read your location. Using your registered district instead.',
          'error',
        )
      },
      { timeout: 10_000, maximumAge: 300_000 },
    )
  }

  const snapshot = weather.data
  const today = snapshot?.daily[0]

  return (
    <>
      <PageHeader
        title="Weather & Alerts"
        subtitle="Forecast for your village, with alerts from AgriGrow's own thresholds."
        badge={snapshot ? <Badge tone="blue">{snapshot.source}</Badge> : undefined}
        actions={
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <Button variant="outline" onClick={requestLocation} loading={locating} icon={<MapPin size={16} aria-hidden />}>
              Use my location
            </Button>
            <Button onClick={() => weather.reload()} icon={<RefreshCw size={16} aria-hidden />}>
              Refresh
            </Button>
          </div>
        }
      />

      <SectionCard title="Forecast location" description="Your farm by default.">
        <div className="gg-grid-tiles">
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
            label="District"
            value={district}
            onChange={(event) => setDistrict(event.target.value)}
            options={districts}
            placeholder={districts.length ? 'Select district' : 'Select a state first'}
          />
          <label className="field">
            <span className="label">Village / town (optional)</span>
            <input
              className="input"
              value={village}
              onChange={(event) => setVillage(event.target.value)}
              placeholder="More precise when filled"
            />
            <span className="hint">Geocoded by name; coordinates are used when you share them.</span>
          </label>
        </div>
        {coords ? (
          <p className="hint" style={{ marginTop: 8 }}>
            Using shared coordinates {coords.latitude.toFixed(3)}, {coords.longitude.toFixed(3)}.{' '}
            <button
              type="button"
              onClick={() => setCoords(null)}
              style={{ border: 'none', background: 'none', padding: 0, color: 'var(--color-primary-ink)', fontWeight: 700, cursor: 'pointer' }}
            >
              Stop using my location
            </button>
          </p>
        ) : null}
      </SectionCard>

      <div style={{ marginTop: '1rem' }}>
        {weather.loading ? (
          <LoadingBlock label="Fetching the open forecast for this place…" />
        ) : weather.error ? (
          <ErrorBlock message={weather.error} onRetry={weather.reload} />
        ) : !snapshot ? (
          <EmptyState title="No forecast yet" body="Choose a district and press refresh." icon={<CloudSun size={20} />} />
        ) : (
          <>
            <div className="gg-grid-panels">
              <SectionCard title="Right now" icon={<CloudSun size={18} aria-hidden />}>
                <div style={{ display: 'flex', gap: '1rem', alignItems: 'center', flexWrap: 'wrap' }}>
                  <div
                    style={{
                      width: 92,
                      height: 92,
                      flexShrink: 0,
                      borderRadius: 18,
                      background: 'var(--color-mint)',
                      color: 'var(--color-primary-ink)',
                      display: 'grid',
                      placeItems: 'center',
                    }}
                    aria-hidden
                  >
                    <Thermometer size={38} />
                  </div>
                  <div>
                    <p style={{ margin: 0, fontSize: '2.1rem', fontWeight: 800, lineHeight: 1 }}>
                      {Math.round(snapshot.current.temperature)}°C
                    </p>
                    <p style={{ margin: '0.2rem 0 0', fontSize: '0.9rem' }}>{snapshot.current.condition}</p>
                    <p style={{ margin: '0.1rem 0 0', fontSize: '0.8rem', color: 'var(--color-muted)' }}>
                      Feels like {Math.round(snapshot.current.apparentTemperature)}°C · {snapshot.placeName},{' '}
                      {snapshot.district}
                    </p>
                  </div>
                </div>

                <div className="gg-grid-stats" style={{ gap: '0.6rem', marginTop: '1rem' }}>
                  <StatCard label="Humidity" value={`${snapshot.current.humidity}%`} icon={<Droplets size={16} />} tone="blue" />
                  <StatCard label="Wind" value={`${Math.round(snapshot.current.windKph)} km/h`} icon={<Wind size={16} />} />
                  <StatCard label="Rain chance" value={`${snapshot.current.rainProbability}%`} icon={<CloudRain size={16} />} tone="amber" />
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', marginTop: '0.85rem', fontSize: '0.82rem', color: 'var(--color-muted)' }}>
                  {snapshot.current.sunriseIso ? (
                    <span style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}>
                      <Sunrise size={16} aria-hidden />
                      {new Date(snapshot.current.sunriseIso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  ) : null}
                  {snapshot.current.sunsetIso ? (
                    <span style={{ display: 'inline-flex', gap: 5, alignItems: 'center' }}>
                      <Sunset size={16} aria-hidden />
                      {new Date(snapshot.current.sunsetIso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  ) : null}
                  <span>Updated {formatDateTime(snapshot.fetchedAt)}</span>
                </div>

                <SourceNote source={`${snapshot.source} (forecast provider)`} at={snapshot.fetchedAt} />
              </SectionCard>

              <SectionCard title="Seven-day forecast" description="Max, min and rain chance.">
                <div className="table-wrap">
                  <table className="gg">
                    <thead>
                      <tr>
                        <th>Day</th>
                        <th>Conditions</th>
                        <th>Max</th>
                        <th>Min</th>
                        <th>Rain</th>
                        <th>Wind</th>
                      </tr>
                    </thead>
                    <tbody>
                      {snapshot.daily.map((day) => (
                        <tr key={day.date}>
                          <td>
                            <strong>{day.dayLabel}</strong>
                          </td>
                          <td>{day.condition}</td>
                          <td>{Math.round(day.tempMax)}°</td>
                          <td>{Math.round(day.tempMin)}°</td>
                          <td>{day.rainProbability}% · {day.rainMm} mm</td>
                          <td>{Math.round(day.windKph)} km/h</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {today ? (
                  <p className="hint" style={{ marginTop: 6 }}>
                    Today: {today.condition}, up to {Math.round(today.tempMax)}°C, {today.rainMm} mm expected.
                  </p>
                ) : null}
              </SectionCard>
            </div>

            <div className="gg-grid-panels" style={{ marginTop: '1rem' }}>
              <SectionCard
                title="AgriGrow agricultural alerts"
                description="From AgriGrow's rule engine — not an official warning."
                icon={<CloudRain size={18} aria-hidden />}
              >
                {alerts.length === 0 ? (
                  <InfoNote tone="success" title="No agricultural alert at your thresholds">
                    No rainfall, heat, cold, wind or dry-spell threshold is crossed for your district.
                  </InfoNote>
                ) : (
                  <div style={{ display: 'grid', gap: '0.7rem' }}>
                    {alerts.map((alert) => (
                      <article
                        key={alert.id}
                        style={{
                          border: `1px solid ${alert.severity === 'severe' ? '#f4cfcd' : '#f0e0ae'}`,
                          background: alert.severity === 'severe' ? '#fdf0ef' : '#fdf6e3',
                          borderRadius: 12,
                          padding: '0.75rem 0.85rem',
                        }}
                      >
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                          <Badge tone={alert.severity === 'severe' || alert.severity === 'warning' ? 'red' : 'amber'}>
                            {alert.severity}
                          </Badge>
                          <strong style={{ fontSize: '0.9rem' }}>{alert.headline}</strong>
                        </div>
                        <p style={{ margin: '0.25rem 0 0', fontSize: '0.84rem' }}>{alert.detail}</p>
                        <ul style={{ margin: '0.4rem 0 0', paddingLeft: '1.05rem', fontSize: '0.83rem' }}>
                          {alert.advice.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                        <p style={{ margin: '0.35rem 0 0', fontSize: '0.72rem', color: 'var(--color-muted)' }}>
                          Source: {alert.source} · {formatDateTime(alert.createdAt)}
                        </p>
                      </article>
                    ))}
                  </div>
                )}
              </SectionCard>

              <SectionCard title="Farming suggestions for your crops" description="From the forecast and your crops.">
                {advice.length === 0 ? (
                  <p className="hint" style={{ margin: 0 }}>
                    No specific action suggested for {profile?.mainCrops?.length ? profile.mainCrops.join(', ') : 'your crops'} right now.
                  </p>
                ) : (
                  <div style={{ display: 'grid', gap: '0.55rem' }}>
                    {advice.map((item) => (
                      <Callout key={item.slice(0, 28)} title="Suggestion" tone="info">
                        {item}
                      </Callout>
                    ))}
                  </div>
                )}

                <div style={{ marginTop: '0.9rem' }}>
                  <InfoNote tone="warn" title="Official warnings are separate">
                    For official cyclone, flood or heat warnings, follow the IMD and your district administration. We do not
                    rebroadcast them, so an empty list here does not mean there is no warning.
                  </InfoNote>
                </div>

                <p style={{ marginTop: '0.8rem', fontSize: '0.84rem' }}>
                  <Link to="/app/disaster" style={{ fontWeight: 700 }}>
                    Report crop damage or read disaster guidance
                  </Link>
                </p>
              </SectionCard>
            </div>
          </>
        )}
      </div>
    </>
  )
}
