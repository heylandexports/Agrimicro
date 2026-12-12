import type { AlertSeverity, WeatherAlert, WeatherDay, WeatherSnapshot } from '../types'

/**
 * Weather integration — REAL external API.
 *
 * Source: Open-Meteo (https://open-meteo.com), which needs no API key, so the
 * weather page shows live forecast data out of the box. If you prefer a
 * key-based provider (OpenWeather, IMD-approved vendor), set WEATHER_API_KEY as
 * a Cloud Function secret and route through `getWeather` in functions/src —
 * never put a key in the browser bundle.
 *
 * Separation of concerns the UI must keep:
 *   - Forecast numbers  → Open-Meteo (official provider data)
 *   - Warnings below    → AgriGrow's own threshold rule engine, NOT an official
 *                         IMD warning. Labelled as such on screen.
 */

const WEATHER_CODES: Record<number, string> = {
  0: 'Clear sky',
  1: 'Mainly clear',
  2: 'Partly cloudy',
  3: 'Overcast',
  45: 'Fog',
  48: 'Freezing fog',
  51: 'Light drizzle',
  53: 'Drizzle',
  55: 'Heavy drizzle',
  56: 'Freezing drizzle',
  57: 'Heavy freezing drizzle',
  61: 'Light rain',
  63: 'Moderate rain',
  65: 'Heavy rain',
  66: 'Freezing rain',
  67: 'Heavy freezing rain',
  71: 'Light snow',
  73: 'Snow',
  75: 'Heavy snow',
  77: 'Snow grains',
  80: 'Rain showers',
  81: 'Moderate rain showers',
  82: 'Violent rain showers',
  85: 'Snow showers',
  86: 'Heavy snow showers',
  95: 'Thunderstorm',
  96: 'Thunderstorm with hail',
  99: 'Severe thunderstorm with hail',
}

export function weatherCondition(code: number): string {
  return WEATHER_CODES[code] ?? 'Conditions unavailable'
}

export interface GeocodeResult {
  name: string
  district: string
  state: string
  latitude: number
  longitude: number
  resolvedFrom: 'village' | 'district' | 'coordinates'
}

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

/** Resolves a latitude/longitude for a farmer's village → district fallback. */
export async function geocodePlace(
  village: string,
  district: string,
  state: string,
  fallback?: { latitude?: number; longitude?: number },
): Promise<GeocodeResult> {
  if (fallback?.latitude && fallback?.longitude) {
    return {
      name: village || district,
      district,
      state,
      latitude: fallback.latitude,
      longitude: fallback.longitude,
      resolvedFrom: 'coordinates',
    }
  }

  const attempts: Array<{ query: string; from: GeocodeResult['resolvedFrom'] }> = [
    { query: village, from: 'village' },
    { query: district, from: 'district' },
  ]

  for (const attempt of attempts) {
    if (!attempt.query) continue
    try {
      const url = new URL('https://geocoding-api.open-meteo.com/v1/search')
      url.searchParams.set('name', attempt.query)
      url.searchParams.set('count', '1')
      url.searchParams.set('language', 'en')
      url.searchParams.set('format', 'json')
      const response = await fetch(url.toString())
      if (!response.ok) continue
      const payload = (await response.json()) as {
        results?: Array<{ name: string; latitude: number; longitude: number; admin1?: string }>
      }
      const hit = payload.results?.[0]
      if (hit) {
        return {
          name: attempt.from === 'village' ? hit.name : village || hit.name,
          district,
          state: hit.admin1 ?? state,
          latitude: hit.latitude,
          longitude: hit.longitude,
          resolvedFrom: attempt.from,
        }
      }
    } catch {
      // Try the next candidate; the caller surfaces the final failure.
    }
  }

  throw new Error(
    `Could not find coordinates for "${village || district}". Add the farm location on the My Farm page (or allow precise location) and try again.`,
  )
}

const cache = new Map<string, { at: number; data: WeatherSnapshot }>()
const CACHE_MS = 15 * 60 * 1000

export async function fetchWeather(place: GeocodeResult): Promise<WeatherSnapshot> {
  const key = `${place.latitude.toFixed(3)},${place.longitude.toFixed(3)}`
  const cached = cache.get(key)
  if (cached && Date.now() - cached.at < CACHE_MS) {
    return { ...cached.data, placeName: place.name }
  }

  const url = new URL('https://api.open-meteo.com/v1/forecast')
  url.searchParams.set('latitude', String(place.latitude))
  url.searchParams.set('longitude', String(place.longitude))
  url.searchParams.set(
    'current',
    'temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m,precipitation',
  )
  url.searchParams.set(
    'daily',
    'weather_code,temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,wind_speed_10m_max,sunrise,sunset',
  )
  url.searchParams.set('timezone', 'Asia/Kolkata')
  url.searchParams.set('forecast_days', '7')

  const response = await fetch(url.toString())
  if (!response.ok) {
    throw new Error(`Weather service returned ${response.status}. Please try again in a moment.`)
  }
  const payload = (await response.json()) as {
    current?: {
      temperature_2m: number
      relative_humidity_2m: number
      apparent_temperature: number
      weather_code: number
      wind_speed_10m: number
      precipitation?: number
    }
    daily?: {
      time: string[]
      weather_code: number[]
      temperature_2m_max: number[]
      temperature_2m_min: number[]
      precipitation_sum: number[]
      precipitation_probability_max: number[]
      wind_speed_10m_max: number[]
      sunrise: string[]
      sunset: string[]
    }
  }

  if (!payload.current || !payload.daily) {
    throw new Error('Weather service returned an unexpected response.')
  }

  const daily: WeatherDay[] = payload.daily.time.map((date, index) => {
    const parsed = new Date(`${date}T12:00:00+05:30`)
    return {
      date,
      dayLabel: index === 0 ? 'Today' : DAY_LABELS[parsed.getDay()],
      code: payload.daily!.weather_code[index],
      condition: weatherCondition(payload.daily!.weather_code[index]),
      tempMax: Math.round(payload.daily!.temperature_2m_max[index]),
      tempMin: Math.round(payload.daily!.temperature_2m_min[index]),
      rainProbability: payload.daily!.precipitation_probability_max[index] ?? 0,
      rainMm: Math.round((payload.daily!.precipitation_sum[index] ?? 0) * 10) / 10,
      windKph: Math.round(payload.daily!.wind_speed_10m_max[index] ?? 0),
    }
  })

  const snapshot: WeatherSnapshot = {
    placeName: place.name,
    district: place.district,
    state: place.state,
    latitude: place.latitude,
    longitude: place.longitude,
    fetchedAt: Date.now(),
    source: 'Open-Meteo (open-meteo.com) — live forecast API',
    current: {
      temperature: Math.round(payload.current.temperature_2m),
      apparentTemperature: Math.round(payload.current.apparent_temperature),
      humidity: Math.round(payload.current.relative_humidity_2m),
      windKph: Math.round(payload.current.wind_speed_10m),
      condition: weatherCondition(payload.current.weather_code),
      code: payload.current.weather_code,
      rainProbability: daily[0]?.rainProbability ?? 0,
      sunriseIso: payload.daily.sunrise[0],
      sunsetIso: payload.daily.sunset[0],
    },
    daily,
  }

  cache.set(key, { at: Date.now(), data: snapshot })
  return snapshot
}

/**
 * AgriGrow agricultural alert rule engine.
 * These are OUR thresholds applied to provider data — never an official warning.
 */
export function deriveAlerts(snapshot: WeatherSnapshot): WeatherAlert[] {
  const alerts: WeatherAlert[] = []
  const push = (
    type: WeatherAlert['type'],
    severity: AlertSeverity,
    headline: string,
    detail: string,
    advice: string[],
  ) =>
    alerts.push({
      id: `wa_${type}_${snapshot.fetchedAt}`,
      type,
      severity,
      headline,
      detail,
      advice,
      source: 'AgriGrow rule engine',
      district: snapshot.district,
      createdAt: snapshot.fetchedAt,
    })

  const wettest = [...snapshot.daily].sort((a, b) => b.rainMm - a.rainMm)[0]
  if (wettest && (wettest.rainMm >= 40 || (wettest.rainMm >= 20 && wettest.rainProbability >= 80))) {
    push(
      'Heavy rain',
      wettest.rainMm >= 80 ? 'severe' : 'warning',
      `Heavy rain likely on ${wettest.dayLabel} (${wettest.rainMm} mm)`,
      `Forecast shows ${wettest.rainMm} mm with a ${wettest.rainProbability}% chance in ${snapshot.district}.`,
      [
        'Stop irrigation for the next 48 hours — you will not get the water back.',
        'Clear field drains and open the low corner of the plot so water does not stand.',
        'Harvest anything ready and move it under cover before the rain starts.',
        'Do not spray within 6 hours of expected rain; it will wash off and waste money.',
        'Secure harvested paddy bags on pallets, not on bare ground.',
      ],
    )
  }

  const hottest = [...snapshot.daily].sort((a, b) => b.tempMax - a.tempMax)[0]
  if (hottest && hottest.tempMax >= 38) {
    push(
      'Heat',
      hottest.tempMax >= 42 ? 'warning' : 'watch',
      `High temperature on ${hottest.dayLabel} (${hottest.tempMax}°C)`,
      `Daytime maximum reaches ${hottest.tempMax}°C in ${snapshot.district}.`,
      [
        'Irrigate early morning or after 6 pm to cut evaporation loss.',
        'Mulch around the base of vegetable plants to keep soil temperature down.',
        'Flowering tomato and chilli can drop fruit above 38°C — avoid water stress at that stage.',
        'Do not spray in the afternoon heat; risk of leaf burn and poor uptake.',
      ],
    )
  }

  const coldest = [...snapshot.daily].sort((a, b) => a.tempMin - b.tempMin)[0]
  if (coldest && coldest.tempMin <= 12) {
    push(
      'Cold',
      coldest.tempMin <= 8 ? 'warning' : 'watch',
      `Low night temperature on ${coldest.dayLabel} (${coldest.tempMin}°C)`,
      `Night minimum drops to ${coldest.tempMin}°C.`,
      [
        'Light evening irrigation keeps soil warmer overnight than a dry field.',
        'Young transplants and nursery trays benefit from a light straw cover at night.',
        'Avoid nitrogen top-dressing right before a cold spell.',
      ],
    )
  }

  const windiest = [...snapshot.daily].sort((a, b) => b.windKph - a.windKph)[0]
  if (windiest && windiest.windKph >= 35) {
    push(
      'Wind',
      windiest.windKph >= 55 ? 'warning' : 'watch',
      `Strong wind on ${windiest.dayLabel} (${windiest.windKph} km/h)`,
      `Sustained wind speed reaches ${windiest.windKph} km/h.`,
      [
        'Stake tall crops such as banana and staked tomato before the wind arrives.',
        'Do not spray — drift will miss the target and may damage a neighbour’s crop.',
        'Secure shade nets and polyhouse sheets; check the anchor points today.',
      ],
    )
  }

  const stormy = snapshot.daily.find((day) => day.code >= 95)
  if (stormy) {
    push(
      'Storm',
      stormy.code >= 96 ? 'severe' : 'warning',
      `Thunderstorm risk on ${stormy.dayLabel}`,
      `The forecast includes ${stormy.condition.toLowerCase()} for ${snapshot.district}.`,
      [
        'Stay out of open fields during thunder and lightning.',
        'Unplug irrigation pump starters before the storm front arrives.',
        'Harvest mature crops that would be damaged by hail.',
      ],
    )
  }

  const totalRain = snapshot.daily.reduce((sum, day) => sum + day.rainMm, 0)
  if (totalRain < 1 && hottest && hottest.tempMax >= 34) {
    push(
      'Drought',
      'watch',
      'Dry week ahead — no meaningful rainfall in the 7-day forecast',
      `Total forecast rainfall is ${totalRain.toFixed(1)} mm with maximum temperatures around ${hottest.tempMax}°C.`,
      [
        'Prioritise limited water for the youngest and highest-value blocks.',
        'Switch to alternate-day drip rather than a shorter run every day.',
        'Delay top-dressing until soil moisture returns; fertiliser on dry soil is wasted.',
        'Check the borewell yield and plan the next two weeks before it drops further.',
      ],
    )
  }

  return alerts
}

/**
 * Crop-specific farming suggestions built from the forecast.
 * These are AI-style generated advisories (rule based here), explicitly NOT
 * official warnings — the UI shows them in a separate block with its own label.
 */
export function buildFarmingAdvice(snapshot: WeatherSnapshot, crops: string[]): string[] {
  const advice: string[] = []
  const today = snapshot.daily[0]
  const tomorrow = snapshot.daily[1]
  const cropList = crops.length ? crops.slice(0, 3).join(', ') : 'your standing crop'

  if (today && today.rainProbability >= 60) {
    advice.push(
      `Rain is likely today (${today.rainProbability}% chance, ${today.rainMm} mm). Skip irrigation for ${cropList} — most vegetable crops in this soil hold enough moisture for 2 days of rain.`,
    )
  } else if (today && today.tempMax >= 35) {
    advice.push(
      `Hot day ahead (${today.tempMax}°C max). Irrigate ${cropList} before 8 am so water reaches the root zone rather than evaporating.`,
    )
  } else {
    advice.push(
      `Conditions are moderate today (${today?.tempMax ?? '—'}°C max, ${snapshot.current.humidity}% humidity). A normal irrigation schedule is fine for ${cropList}.`,
    )
  }

  if (tomorrow && tomorrow.rainMm >= 20) {
    advice.push(
      `Rain on ${tomorrow.dayLabel} (${tomorrow.rainMm} mm). Harvest mature vegetables today and cover harvested paddy — two days of rain on an open heap causes sprouting and discolouration.`,
    )
  }

  if (snapshot.current.humidity >= 85 && snapshot.current.rainProbability >= 50) {
    advice.push(
      'High humidity with rain raises the risk of leaf blight and fruit rot. Improve drainage, remove infected leaves, and avoid overhead watering for the next three days.',
    )
  }

  if (snapshot.current.windKph >= 25) {
    advice.push(
      `Wind is around ${snapshot.current.windKph} km/h. Postpone spraying and check that staking on tomato and banana is firm.`,
    )
  }

  advice.push(
    'These suggestions come from AgriGrow using your district forecast and registered crops. They are not official warnings — for crop-protection decisions confirm with your block agricultural officer or the Kisan Call Centre (1800-180-1551).',
  )

  return advice
}
