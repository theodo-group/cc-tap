'use client'

import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  type TooltipContentProps,
} from 'recharts'
import type { DailyActivity } from '@/types/claude'
import { format, parseISO, subDays } from 'date-fns'
import { formatAxisValue, niceScale, scaleWithIntervals } from '@/lib/chart-scale'

const SERIES_LABELS: Record<string, string> = {
  messages: 'messages (left axis)',
  sessions: 'sessions (right axis)',
}

interface Props {
  data: DailyActivity[]
  days?: number
  dateFrom?: string
  dateTo?: string
}

function CustomTooltip({ active, payload, label }: Partial<TooltipContentProps<number, string>>) {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-card border border-border rounded-md px-3 py-2 text-[13px]">
      <p className="text-muted-foreground mb-1">{label}</p>
      {payload.map((p: { name: string; value: number; color: string }) => (
        <p key={p.name} style={{ color: p.color }}>
          {p.name}: <span className="font-bold">{p.value.toLocaleString()}</span>
        </p>
      ))}
    </div>
  )
}

function toIsoDate(val: string): string | null {
  const m = val.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/)
  if (m) {
    const [, month, day, year] = m
    return `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
  }
  const iso = val.match(/^(\d{4})-(\d{2})-(\d{2})/)
  return iso ? val.slice(0, 10) : null
}

function parseDateInput(val: string): Date | null {
  const parsed = new Date(val)
  return isNaN(parsed.getTime()) ? null : parsed
}

export function UsageOverTimeChart({ data, days = 90, dateFrom, dateTo }: Props) {
  let filtered: { date: string; messages: number; sessions: number }[]

  if (dateFrom && dateTo) {
    const fromStr = toIsoDate(dateFrom.trim())
    const toStr = toIsoDate(dateTo.trim())
    if (fromStr && toStr && fromStr <= toStr) {
      filtered = data
        .filter((d) => {
          const dataDate = /^\d{4}-\d{2}-\d{2}/.test(d.date)
            ? d.date.slice(0, 10)
            : toIsoDate(d.date)
          if (!dataDate) return false
          return dataDate >= fromStr && dataDate <= toStr
        })
        .map((d) => ({
          date: (() => {
            try {
              const parsed = d.date.includes('-') ? parseISO(d.date) : new Date(d.date)
              return isNaN(parsed.getTime()) ? d.date : format(parsed, 'MMM d')
            } catch {
              return d.date
            }
          })(),
          messages: d.messageCount,
          sessions: d.sessionCount,
        }))
    } else {
      filtered = []
    }
  } else {
    const cutoff = subDays(new Date(), days)
    filtered = data
      .filter((d) => parseISO(d.date) >= cutoff)
      .map((d) => ({
        date: format(parseISO(d.date), 'MMM d'),
        messages: d.messageCount,
        sessions: d.sessionCount,
      }))
  }

  if (filtered.length === 0) {
    const from = dateFrom && dateTo ? parseDateInput(dateFrom) : null
    const to = dateFrom && dateTo ? parseDateInput(dateTo) : null
    const isFuture = from && to && from > new Date()
    return (
      <div className="flex flex-col items-center justify-center h-48 text-muted-foreground text-sm gap-1">
        <span>no data</span>
        {isFuture && (
          <span className="text-[12px] text-muted-foreground/60">(selected range is in the future)</span>
        )}
        {dateFrom && dateTo && !isFuture && (
          <span className="text-[12px] text-muted-foreground/60">(no activity in this date range)</span>
        )}
      </div>
    )
  }

  const scale = niceScale(Math.max(0, ...filtered.map(d => d.messages)))
  const sessionScale = scaleWithIntervals(Math.max(0, ...filtered.map(d => d.sessions)), scale.ticks.length - 1, { wholeSteps: true })

  return (
    <ResponsiveContainer width="100%" height={220}>
      <AreaChart data={filtered} margin={{ top: 8, right: -24, left: -10, bottom: 0 }}>
        <defs>
          <linearGradient id="gradMessages" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%"  stopColor="var(--primary)" stopOpacity={0.3} />
            <stop offset="95%" stopColor="var(--primary)" stopOpacity={0} />
          </linearGradient>
          <linearGradient id="gradSessions" x1="0" y1="0" x2="0" y2="1">
            <stop offset="5%"  stopColor="var(--tap-good)" stopOpacity={0.2} />
            <stop offset="95%" stopColor="var(--tap-good)" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
        <XAxis
          dataKey="date"
          tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }}
          tickLine={false}
          axisLine={false}
          interval="preserveStartEnd"
        />
        <YAxis
          yAxisId="messages"
          tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }}
          tickLine={false}
          axisLine={false}
          domain={[0, scale.max]}
          ticks={scale.ticks}
          tickFormatter={v => formatAxisValue(v, scale.step)}
        />
        <YAxis
          yAxisId="sessions"
          orientation="right"
          tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }}
          tickLine={false}
          axisLine={false}
          domain={[0, sessionScale.max]}
          ticks={sessionScale.ticks}
          tickFormatter={v => formatAxisValue(v, sessionScale.step)}
        />
        <Tooltip content={<CustomTooltip />} />
        <Legend
          wrapperStyle={{ fontSize: 12, paddingTop: 8 }}
          formatter={(value) => (
            <span style={{ color: 'var(--muted-foreground)', fontSize: 12 }}>{SERIES_LABELS[value] ?? value}</span>
          )}
        />
        <Area
          yAxisId="messages"
          type="monotone"
          dataKey="messages"
          stroke="var(--primary)"
          strokeWidth={2}
          fill="url(#gradMessages)"
          dot={false}
          activeDot={{ r: 3, fill: 'var(--primary)' }}
        />
        <Area
          yAxisId="sessions"
          type="monotone"
          dataKey="sessions"
          stroke="var(--tap-good)"
          strokeWidth={1.5}
          fill="url(#gradSessions)"
          dot={false}
          activeDot={{ r: 3, fill: 'var(--tap-good)' }}
        />
      </AreaChart>
    </ResponsiveContainer>
  )
}
