import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

/**
 * Recharts wrappers with the AgriGrow chart styling in one place.
 * Each chart is given an explicit aria-label describing what it shows, since a
 * canvas chart is invisible to a screen reader.
 */

export type ChartRow = Record<string, string | number | null>

export interface SeriesSpec {
  key: string
  label: string
  color?: string
  dashed?: boolean
}

const AXIS_TICK = { fontSize: 11, fill: '#4b5563' }
const GRID = '#eef2ec'
const TOOLTIP_STYLE = {
  borderRadius: 10,
  border: '1px solid #dfe7db',
  fontSize: 12,
  boxShadow: '0 8px 24px -14px rgba(20,83,45,0.35)',
}

export function TrendChart({
  rows,
  xKey,
  series,
  height = 240,
  label,
  currency = false,
}: {
  rows: ChartRow[]
  xKey: string
  series: SeriesSpec[]
  height?: number
  label: string
  currency?: boolean
}) {
  return (
    <div style={{ width: '100%', height }} role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} margin={{ top: 6, right: 10, bottom: 0, left: currency ? 4 : -14 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey={xKey} tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: GRID }} />
          <YAxis
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            width={currency ? 62 : 46}
            tickFormatter={(value: number) => (currency ? `₹${Math.round(value)}` : String(value))}
          />
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            formatter={(value) => (currency ? `₹${Number(value).toFixed(1)}` : String(value))}
          />
          {series.length > 1 ? <Legend wrapperStyle={{ fontSize: 12 }} /> : null}
          {series.map((spec) => (
            <Line
              key={spec.key}
              type="monotone"
              dataKey={spec.key}
              name={spec.label}
              stroke={spec.color ?? '#1b7237'}
              strokeWidth={2.2}
              strokeDasharray={spec.dashed ? '5 4' : undefined}
              dot={false}
              connectNulls
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

export function BarsChart({
  rows,
  xKey,
  series,
  height = 240,
  label,
  currency = false,
}: {
  rows: ChartRow[]
  xKey: string
  series: SeriesSpec[]
  height?: number
  label: string
  currency?: boolean
}) {
  return (
    <div style={{ width: '100%', height }} role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 6, right: 10, bottom: 0, left: currency ? 4 : -14 }}>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey={xKey} tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: GRID }} />
          <YAxis
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
            width={currency ? 62 : 46}
            tickFormatter={(value: number) => (currency ? `₹${Math.round(value)}` : String(value))}
          />
          <Tooltip
            contentStyle={TOOLTIP_STYLE}
            formatter={(value) => (currency ? `₹${Number(value).toFixed(0)}` : String(value))}
          />
          {series.length > 1 ? <Legend wrapperStyle={{ fontSize: 12 }} /> : null}
          {series.map((spec) => (
            <Bar
              key={spec.key}
              dataKey={spec.key}
              name={spec.label}
              fill={spec.color ?? '#1b7237'}
              radius={[5, 5, 0, 0]}
              maxBarSize={44}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function AreaTrendChart({
  rows,
  xKey,
  series,
  height = 220,
  label,
}: {
  rows: ChartRow[]
  xKey: string
  series: SeriesSpec[]
  height?: number
  label: string
}) {
  return (
    <div style={{ width: '100%', height }} role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={rows} margin={{ top: 6, right: 10, bottom: 0, left: -14 }}>
          <defs>
            {series.map((spec) => (
              <linearGradient key={spec.key} id={`grad-${spec.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={spec.color ?? '#1b7237'} stopOpacity={0.32} />
                <stop offset="100%" stopColor={spec.color ?? '#1b7237'} stopOpacity={0.02} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid stroke={GRID} vertical={false} />
          <XAxis dataKey={xKey} tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: GRID }} />
          <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} width={46} />
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          {series.map((spec) => (
            <Area
              key={spec.key}
              type="monotone"
              dataKey={spec.key}
              name={spec.label}
              stroke={spec.color ?? '#1b7237'}
              strokeWidth={2}
              fill={`url(#grad-${spec.key})`}
              connectNulls
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}

const PIE_COLORS = ['#1b7237', '#65a765', '#a1720a', '#1e4f8a', '#7c5aa6', '#b3282d', '#4b8f8c', '#8a6d3b']

export function PieBreakdown({
  rows,
  height = 240,
  label,
}: {
  rows: Array<{ name: string; value: number }>
  height?: number
  label: string
}) {
  return (
    <div style={{ width: '100%', height }} role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Tooltip contentStyle={TOOLTIP_STYLE} />
          <Pie data={rows} dataKey="value" nameKey="name" innerRadius="52%" outerRadius="82%" paddingAngle={2}>
            {rows.map((row, index) => (
              <Cell key={row.name} fill={PIE_COLORS[index % PIE_COLORS.length]} />
            ))}
          </Pie>
          <Legend wrapperStyle={{ fontSize: 12 }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  )
}
