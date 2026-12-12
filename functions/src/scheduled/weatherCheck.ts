import { onSchedule } from 'firebase-functions/v2/scheduler'
import { getFirestore, FieldValue } from 'firebase-admin/firestore'
import { notifyFarmer } from '../notifications/send.js'

/**
 * scheduledWeatherCheck — runs every six hours.
 *
 * For every district that has at least one farmer, it pulls the open forecast
 * (Open-Meteo, no key required), applies AgriGrow's own agricultural thresholds
 * and stores the resulting alerts in `weatherAlerts`. Alerts that cross a
 * warning threshold also create one notification per farmer in the district.
 *
 * These are OUR thresholds on provider data. They are never labelled as official
 * meteorological warnings, and the app says so on the Weather page.
 */

const DISTRICT_COORDS: Record<string, { latitude: number; longitude: number }> = {
  Thanjavur: { latitude: 10.787, longitude: 79.1378 },
  Tiruchirappalli: { latitude: 10.7905, longitude: 78.7047 },
  Coimbatore: { latitude: 11.0168, longitude: 76.9558 },
  Madurai: { latitude: 9.9252, longitude: 78.1198 },
  Salem: { latitude: 11.6643, longitude: 78.146 },
  Erode: { latitude: 11.341, longitude: 77.7172 },
  Tirunelveli: { latitude: 8.7139, longitude: 77.7567 },
  Kanyakumari: { latitude: 8.0883, longitude: 77.5385 },
  Vellore: { latitude: 12.9165, longitude: 79.1325 },
  Cuddalore: { latitude: 11.748, longitude: 79.7714 },
  Nagapattinam: { latitude: 10.7658, longitude: 79.8449 },
  Ramanathapuram: { latitude: 9.3639, longitude: 78.8395 },
}

interface DayForecast {
  date: string
  rainMm: number
  rainProbability: number
  tempMax: number
  tempMin: number
  windKph: number
  code: number
}

async function fetchForecast(latitude: number, longitude: number): Promise<DayForecast[]> {
  const url = new URL('https://api.open-meteo.com/v1/forecast')
  url.searchParams.set('latitude', String(latitude))
  url.searchParams.set('longitude', String(longitude))
  url.searchParams.set(
    'daily',
    'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max',
  )
  url.searchParams.set('timezone', 'Asia/Kolkata')
  url.searchParams.set('forecast_days', '7')

  const response = await fetch(url.toString())
  if (!response.ok) throw new Error(`Forecast provider returned ${response.status}`)
  const payload = (await response.json()) as {
    daily?: {
      time?: string[]
      weather_code?: number[]
      temperature_2m_max?: number[]
      temperature_2m_min?: number[]
      precipitation_sum?: number[]
      precipitation_probability_max?: number[]
      wind_speed_10m_max?: number[]
    }
  }

  const daily = payload.daily
  if (!daily?.time) return []

  return daily.time.map((date, index) => ({
    date,
    code: Number(daily.weather_code?.[index] ?? 0),
    rainMm: Number(daily.precipitation_sum?.[index] ?? 0),
    rainProbability: Number(daily.precipitation_probability_max?.[index] ?? 0),
    tempMax: Number(daily.temperature_2m_max?.[index] ?? 0),
    tempMin: Number(daily.temperature_2m_min?.[index] ?? 0),
    windKph: Number(daily.wind_speed_10m_max?.[index] ?? 0),
  }))
}

interface DerivedAlert {
  type: string
  severity: 'info' | 'watch' | 'warning' | 'severe'
  headline: string
  detail: string
  advice: string[]
}

function deriveAlerts(district: string, days: DayForecast[]): DerivedAlert[] {
  const alerts: DerivedAlert[] = []
  if (!days.length) return alerts

  const wettest = [...days].sort((a, b) => b.rainMm - a.rainMm)[0]
  if (wettest.rainMm >= 40 || (wettest.rainMm >= 20 && wettest.rainProbability >= 80)) {
    alerts.push({
      type: 'Heavy rain',
      severity: wettest.rainMm >= 80 ? 'severe' : 'warning',
      headline: `Heavy rain likely on ${wettest.date} (${wettest.rainMm} mm)`,
      detail: `Forecast shows ${wettest.rainMm} mm with a ${wettest.rainProbability}% chance in ${district}.`,
      advice: [
        'Stop irrigation for the next 48 hours.',
        'Clear field drains before the rain starts.',
        'Harvest anything ready and move it under cover.',
      ],
    })
  }

  const hottest = [...days].sort((a, b) => b.tempMax - a.tempMax)[0]
  if (hottest.tempMax >= 38) {
    alerts.push({
      type: 'Heat',
      severity: hottest.tempMax >= 42 ? 'warning' : 'watch',
      headline: `High temperature on ${hottest.date} (${hottest.tempMax}°C)`,
      detail: `Daytime maximum reaches ${hottest.tempMax}°C in ${district}.`,
      advice: [
        'Irrigate early morning or after 6 pm.',
        'Mulch around vegetable plants to keep soil temperature down.',
      ],
    })
  }

  const windiest = [...days].sort((a, b) => b.windKph - a.windKph)[0]
  if (windiest.windKph >= 35) {
    alerts.push({
      type: 'Wind',
      severity: windiest.windKph >= 55 ? 'warning' : 'watch',
      headline: `Strong wind on ${windiest.date} (${Math.round(windiest.windKph)} km/h)`,
      detail: `Sustained wind speed reaches ${Math.round(windiest.windKph)} km/h.`,
      advice: ['Stake tall crops before the wind arrives.', 'Do not spray — drift will miss the target.'],
    })
  }

  const totalRain = days.reduce((sum, day) => sum + day.rainMm, 0)
  if (totalRain < 1 && hottest.tempMax >= 34) {
    alerts.push({
      type: 'Drought',
      severity: 'watch',
      headline: 'Dry week ahead — no meaningful rainfall in the 7-day forecast',
      detail: `Total forecast rainfall is ${totalRain.toFixed(1)} mm with maximum temperatures around ${hottest.tempMax}°C.`,
      advice: [
        'Prioritise limited water for the youngest and highest-value blocks.',
        'Delay top-dressing until soil moisture returns.',
      ],
    })
  }

  return alerts
}

export const scheduledWeatherCheck = onSchedule(
  {
    schedule: 'every 6 hours',
    region: 'asia-south1',
    timeZone: 'Asia/Kolkata',
    timeoutSeconds: 540,
    memory: '512MiB',
  },
  async () => {
    const db = getFirestore()
    const profiles = await db.collection('farmerProfiles').limit(500).get()

    // district → farmer uids
    const byDistrict = new Map<string, string[]>()
    for (const doc of profiles.docs) {
      const data = doc.data() as Record<string, unknown>
      const location = (data.farmLocation ?? {}) as Record<string, unknown>
      const district = String(location.district ?? '')
      if (!district) continue
      const list = byDistrict.get(district) ?? []
      list.push(String(data.uid ?? doc.id))
      byDistrict.set(district, list)
    }

    let written = 0
    let notified = 0

    for (const [district, farmerUids] of byDistrict) {
      const coords = DISTRICT_COORDS[district]
      if (!coords) continue

      try {
        const days = await fetchForecast(coords.latitude, coords.longitude)
        const alerts = deriveAlerts(district, days)
        const day = new Date().toISOString().slice(0, 10)

        for (const alert of alerts) {
          await db
            .collection('weatherAlerts')
            .doc(`wa_${district}_${alert.type.replace(/\s/g, '')}_${day}`)
            .set(
              {
                ...alert,
                source: 'AgriGrow rule engine',
                district,
                createdAt: Date.now(),
                createdAtServer: FieldValue.serverTimestamp(),
              },
              { merge: true },
            )
          written += 1

          if (alert.severity === 'warning' || alert.severity === 'severe') {
            for (const uid of farmerUids) {
              await notifyFarmer({
                userId: uid,
                type: 'weather',
                title: alert.headline,
                body: alert.advice[0] ?? alert.detail,
                link: '/app/weather',
              })
              notified += 1
            }
          }
        }
      } catch (error) {
        console.error(`[scheduledWeatherCheck] ${district} failed:`, error)
      }
    }

    console.log(`[scheduledWeatherCheck] wrote ${written} alerts, sent ${notified} notifications.`)
  },
)
