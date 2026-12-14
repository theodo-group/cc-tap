'use client'

import { BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Cell, ResponsiveContainer } from 'recharts'
import { barChartTooltip } from '@/components/ui/chart-tooltip'

interface Props {
  data: Array<{ day: string; count: number }>
}

export function DayOfWeekChart({ data }: Props) {
  const max = Math.max(...data.map(d => d.count), 1)
  return (
    <div>
      <h3 className="text-[13px] font-bold text-muted-foreground uppercase tracking-widest mb-3">Day of Week</h3>
      <ResponsiveContainer width="100%" height={140}>
        <BarChart data={data} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
          <XAxis dataKey="day" tick={{ fontSize: 12, fill: 'var(--muted-foreground)' }} tickLine={false} axisLine={false} />
          <YAxis tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }} tickLine={false} axisLine={false} width={28} />
          <Tooltip
            {...barChartTooltip}
            formatter={(val: number | undefined) => [(val ?? 0).toLocaleString(), 'messages']}
          />
          <Bar dataKey="count" radius={[2, 2, 0, 0]}>
            {data.map((d, i) => (
              <Cell
                key={i}
                fill={d.count === max ? 'var(--primary)' : 'color-mix(in srgb, var(--muted-foreground) 45%, transparent)'}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
