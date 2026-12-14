import type { CSSProperties } from 'react'

const contentStyle: CSSProperties = {
  background: 'var(--popover)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--radius-md)',
  color: 'var(--popover-foreground)',
  fontSize: 12,
}

const surface = {
  contentStyle,
  labelStyle: { color: 'var(--muted-foreground)', marginBottom: 2 } satisfies CSSProperties,
  itemStyle: { color: 'var(--popover-foreground)', fontWeight: 600, padding: 0 } satisfies CSSProperties,
}

export const barChartTooltip = {
  ...surface,
  cursor: { fill: 'color-mix(in srgb, var(--foreground) 7%, transparent)' },
}

export const lineChartTooltip = {
  ...surface,
  cursor: { stroke: 'var(--input)', strokeWidth: 1 },
}

export const pieChartTooltip = surface
