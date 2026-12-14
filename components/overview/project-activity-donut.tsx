'use client'

import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  Legend,
  type TooltipContentProps,
} from 'recharts'
import { seriesColor } from '@/lib/series-color'
import type { ProjectSummary } from '@/types/claude'
import { formatTokens } from '@/lib/decode'

interface Props {
  projects: ProjectSummary[]
}

function CustomTooltip({ active, payload }: Partial<TooltipContentProps<number, string>>) {
  if (!active || !payload?.length) return null
  const { name, value } = payload[0]
  return (
    <div className="bg-card border border-border rounded-sm px-3 py-2 text-[13px]">
      <p className="text-muted-foreground">{name}</p>
      <p className="text-foreground font-bold">{formatTokens(value)} tokens</p>
    </div>
  )
}

export function ProjectActivityDonut({ projects }: Props) {
  const totalTokens = projects.reduce(
    (s, p) => s + (p.input_tokens ?? 0) + (p.output_tokens ?? 0),
    0
  )

  const data = projects
    .slice(0, 5)
    .map((p) => ({
      name: p.display_name,
      value: (p.input_tokens ?? 0) + (p.output_tokens ?? 0),
    }))
    .filter((d) => d.value > 0)

  const othersTokens = totalTokens - data.reduce((s, d) => s + d.value, 0)
  if (othersTokens > 0) {
    data.push({ name: 'others', value: othersTokens })
  }

  if (data.length === 0) {
    return (
      <div className="flex items-center justify-center h-48 text-muted-foreground text-sm">
        no project data
      </div>
    )
  }

  return (
    <ResponsiveContainer width="100%" height={220}>
      <PieChart margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
        <Pie
          data={data}
          cx="50%"
          cy="50%"
          innerRadius={50}
          outerRadius={80}
          paddingAngle={2}
          dataKey="value"
          strokeWidth={0}
        >
          {data.map((d, i) => (
            <Cell key={i} fill={d.name === 'others' ? 'var(--muted-foreground)' : seriesColor(i)} />
          ))}
        </Pie>
        <Tooltip content={<CustomTooltip />} />
        <Legend
          iconType="circle"
          iconSize={8}
          wrapperStyle={{ fontSize: 12 }}
          formatter={(value) => (
            <span style={{ color: 'var(--muted-foreground)', fontSize: 12 }}>{value}</span>
          )}
        />
      </PieChart>
    </ResponsiveContainer>
  )
}
