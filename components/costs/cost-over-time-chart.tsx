'use client'

import { useMemo } from 'react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer } from 'recharts'
import { formatCost } from '@/lib/decode'
import { formatAxisValue, niceScale } from '@/lib/chart-scale'
import { fillDailyGaps, formatDayLabel } from '@/lib/daily-series'
import { modelLabel, modelShortId } from '@/lib/model-label'
import type { DailyCost } from '@/types/claude'

const MODEL_COLORS: Record<string, string> = {
  'claude-fable-5.2': 'var(--tap-series-4)',
  'claude-fable-5.1': 'color-mix(in srgb, var(--tap-series-4) 75%, transparent)',
  'claude-fable-5': 'color-mix(in srgb, var(--tap-series-4) 55%, transparent)',
  'claude-opus-5.5': 'var(--tap-series-1)',
  'claude-opus-5': 'color-mix(in srgb, var(--tap-series-1) 85%, transparent)',
  'claude-opus-4.8': 'color-mix(in srgb, var(--tap-series-1) 70%, transparent)',
  'claude-opus-4.7': 'color-mix(in srgb, var(--tap-series-1) 60%, transparent)',
  'claude-opus-4.6': 'color-mix(in srgb, var(--tap-series-1) 50%, transparent)',
  'claude-opus-4.5': 'color-mix(in srgb, var(--tap-series-1) 40%, transparent)',
  'claude-sonnet-5.5': 'var(--tap-series-2)',
  'claude-sonnet-5': 'color-mix(in srgb, var(--tap-series-2) 75%, transparent)',
  'claude-sonnet-4.6': 'color-mix(in srgb, var(--tap-series-2) 55%, transparent)',
  'claude-haiku-4.5': 'var(--tap-series-3)',
}

const UNKNOWN_MODEL_COLOR = 'var(--muted-foreground)'

function colorForModel(m: string): string {
  const id = modelShortId(m)
  return (id && MODEL_COLORS[id]) ?? UNKNOWN_MODEL_COLOR
}

function shortModel(m: string): string {
  return modelLabel(m) ?? m
}

interface Props {
  daily: DailyCost[]
}

export function CostOverTimeChart({ daily }: Props) {
  const { data, models, scale } = useMemo(() => {
    const filled = fillDailyGaps<DailyCost>(daily, date => ({ date, costs: {}, total: 0 }))
    const modelSet = new Set<string>()
    for (const d of filled) Object.keys(d.costs ?? {}).forEach(m => modelSet.add(m))
    const models = [...modelSet]
    return {
      data: filled.map(d => ({
        date: d.date,
        ...Object.fromEntries(models.map(m => [m, d.costs[m] ?? 0])),
        total: d.total,
      })),
      models,
      scale: niceScale(Math.max(0, ...filled.map(d => d.total))),
    }
  }, [daily])

  return (
    <ResponsiveContainer width="100%" height={220}>
      <BarChart data={data} margin={{ top: 4, right: 24, bottom: 0, left: 0 }} barCategoryGap={1}>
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
          tickFormatter={v => formatAxisValue(v, scale.step, { prefix: '$' })}
          width={52}
        />
        <Tooltip
          cursor={{ fill: 'var(--muted)', opacity: 0.5 }}
          contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', fontSize: 12 }}
          labelFormatter={label => formatDayLabel(String(label))}
          formatter={(val: number | undefined, name?: string) => [formatCost(val ?? 0), shortModel(name ?? '')]}
        />
        {models.map(m => (
          <Bar key={m} dataKey={m} stackId="cost" fill={colorForModel(m)} isAnimationActive={false} />
        ))}
      </BarChart>
    </ResponsiveContainer>
  )
}
