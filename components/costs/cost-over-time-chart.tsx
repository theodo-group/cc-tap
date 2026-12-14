'use client'

import { useMemo } from 'react'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ReferenceDot,
  ResponsiveContainer,
  type TooltipContentProps,
} from 'recharts'
import { barChartTooltip } from '@/components/ui/chart-tooltip'
import { formatCost, formatSpend, pluralize } from '@/lib/decode'
import { formatAxisValue, niceScale, outlierCeiling, spacedPeaks } from '@/lib/chart-scale'
import { fillDailyGaps, formatDayLabel } from '@/lib/daily-series'
import { modelLabel, parseModel } from '@/lib/model-label'
import type { DailyCost } from '@/types/claude'

const OTHER_FAMILY = 'other'
const MAX_OFF_SCALE_LABELS = 6

const FAMILY_COLORS: Record<string, string> = {
  opus: 'var(--tap-series-1)',
  sonnet: 'var(--tap-series-2)',
  haiku: 'var(--tap-series-3)',
  fable: 'var(--tap-series-4)',
  mythos: 'var(--tap-series-5)',
  [OTHER_FAMILY]: 'var(--muted-foreground)',
}

function familyOf(model: string): string {
  return parseModel(model)?.family ?? OTHER_FAMILY
}

function familyLabel(family: string): string {
  return `${family[0].toUpperCase()}${family.slice(1)}`
}

interface DayRow {
  date: string
  total: number
  models: Array<{ model: string; cost: number }>
  [family: string]: unknown
}

function DayTooltip({ active, payload }: Partial<TooltipContentProps<number, string>>) {
  const day = payload?.[0]?.payload as DayRow | undefined
  if (!active || !day) return null
  return (
    <div className="min-w-44 rounded-md border border-border bg-popover px-3 py-2 text-[12px] text-popover-foreground shadow-sm [font-variant-numeric:tabular-nums]">
      <div className="flex items-baseline justify-between gap-6">
        <span className="text-muted-foreground">{formatDayLabel(day.date)}</span>
        <span className="text-[13px] font-semibold">{day.total > 0 ? formatSpend(day.total) : 'No spend'}</span>
      </div>
      {day.models.length > 1 && (
        <ul className="mt-1.5 space-y-0.5 border-t border-border pt-1.5">
          {day.models.map(({ model, cost }) => (
            <li key={model} className="flex items-center gap-2">
              <span className="size-2 shrink-0 rounded-xs" style={{ background: FAMILY_COLORS[familyOf(model)] }} aria-hidden />
              <span className="text-muted-foreground">{modelLabel(model) ?? model}</span>
              <span className="ml-auto pl-4">{formatCost(cost)}</span>
            </li>
          ))}
        </ul>
      )}
      {day.models.length === 1 && (
        <p className="mt-0.5 flex items-center gap-2 text-muted-foreground">
          <span className="size-2 shrink-0 rounded-xs" style={{ background: FAMILY_COLORS[familyOf(day.models[0].model)] }} aria-hidden />
          {modelLabel(day.models[0].model) ?? day.models[0].model}
        </p>
      )}
    </div>
  )
}

interface Props {
  daily: DailyCost[]
}

export function CostOverTimeChart({ daily }: Props) {
  const { data, families, scale, offScale, labelled, unlabelled } = useMemo(() => {
    const filled = fillDailyGaps<DailyCost>(daily, date => ({ date, costs: {}, total: 0 }))
    const familyTotals = new Map<string, number>()
    const days: DayRow[] = filled.map(d => {
      const byFamily: Record<string, number> = {}
      for (const [model, cost] of Object.entries(d.costs ?? {})) {
        const family = familyOf(model)
        byFamily[family] = (byFamily[family] ?? 0) + cost
        familyTotals.set(family, (familyTotals.get(family) ?? 0) + cost)
      }
      const models = Object.entries(d.costs ?? {})
        .filter(([, cost]) => cost > 0)
        .map(([model, cost]) => ({ model, cost }))
        .sort((a, b) => b.cost - a.cost)
      return { ...byFamily, date: d.date, total: d.total, models }
    })
    const families = [...familyTotals]
      .filter(([, total]) => total > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([family, total]) => ({ family, total }))
    const noSpend = Object.fromEntries(families.map(({ family }) => [family, 0]))
    const data: DayRow[] = days.map(day => ({ ...noSpend, ...day }))
    const totals = data.map(d => d.total)
    const scale = niceScale(outlierCeiling(totals) ?? Math.max(0, ...totals))
    const offScale = data.filter(d => d.total > scale.max)
    const labelled = spacedPeaks(totals, scale.max, Math.ceil(data.length / MAX_OFF_SCALE_LABELS)).map(i => data[i])
    const unlabelled = offScale.filter(d => !labelled.includes(d))
    return { data, families, scale, offScale, labelled, unlabelled }
  }, [daily])

  return (
    <div>
      <ResponsiveContainer width="100%" height={240}>
        <BarChart data={data} margin={{ top: 20, right: 24, bottom: 0, left: 0 }} barCategoryGap={1}>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey="date"
            tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
            tickLine={false}
            axisLine={false}
            tickFormatter={formatDayLabel}
            minTickGap={24}
          />
          <YAxis
            tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
            tickLine={false}
            axisLine={false}
            domain={[0, scale.max]}
            ticks={scale.ticks}
            allowDataOverflow
            tickFormatter={v => formatAxisValue(v, scale.step, { prefix: '$' })}
            width={52}
          />
          <Tooltip cursor={barChartTooltip.cursor} content={<DayTooltip />} />
          {families.map(({ family }) => (
            <Bar key={family} dataKey={family} stackId="cost" fill={FAMILY_COLORS[family]} isAnimationActive={false} />
          ))}
          {labelled.map(d => (
            <ReferenceDot
              key={d.date}
              x={d.date}
              y={scale.max}
              r={0}
              label={{ value: `↑ ${formatSpend(d.total)}`, position: 'top', fontSize: 11, fontWeight: 600, fill: 'var(--foreground)' }}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-muted-foreground [font-variant-numeric:tabular-nums]">
        {families.map(({ family, total }) => (
          <span key={family} className="flex items-center gap-1.5">
            <span className="size-2 rounded-xs" style={{ background: FAMILY_COLORS[family] }} aria-hidden />
            {familyLabel(family)}
            <span className="font-medium text-foreground">{formatSpend(total)}</span>
          </span>
        ))}
        {offScale.length > 0 && (
          <span className="ml-auto">
            ↑ {offScale.length} {pluralize(offScale.length, 'day')} above {formatAxisValue(scale.max, scale.step, { prefix: '$' })}, cut off so the other days stay readable
            {unlabelled.length > 0 && `. Not labelled: ${unlabelled.map(d => `${formatDayLabel(d.date)} ${formatSpend(d.total)}`).join(', ')}`}
          </span>
        )}
      </div>
    </div>
  )
}
