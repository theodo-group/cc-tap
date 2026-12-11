'use client'

import { BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell, ResponsiveContainer } from 'recharts'
import { formatCost } from '@/lib/decode'
import { formatAxisValue, niceScale } from '@/lib/chart-scale'
import type { ProjectCost } from '@/types/claude'

interface Props {
  projects: ProjectCost[]
}

export function CostByProjectChart({ projects }: Props) {
  const top = projects.slice(0, 12)
  const scale = niceScale(Math.max(0, ...top.map(p => p.estimated_cost)))

  return (
    <div>
      <ResponsiveContainer width="100%" height={Math.max(120, top.length * 28)}>
        <BarChart data={top} layout="vertical" margin={{ top: 0, right: 60, bottom: 0, left: 8 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
          <XAxis
            type="number"
            tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
            tickLine={false}
            axisLine={false}
            domain={[0, scale.max]}
            ticks={scale.ticks}
            tickFormatter={v => formatAxisValue(v, scale.step, { prefix: '$' })}
          />
          <YAxis
            type="category"
            dataKey="display_name"
            tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }}
            tickLine={false}
            axisLine={false}
            width={90}
          />
          <Tooltip
            contentStyle={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', fontSize: 12 }}
            formatter={(val: number | undefined) => [formatCost(val ?? 0), 'Estimated cost']}
          />
          <Bar dataKey="estimated_cost" radius={[0, 2, 2, 0]}>
            {top.map((_, i) => (
              <Cell key={i} fill={`color-mix(in srgb, var(--primary) ${Math.max(30, 100 - i * 7)}%, transparent)`} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
