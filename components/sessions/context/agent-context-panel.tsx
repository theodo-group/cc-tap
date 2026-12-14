'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { apiFetch } from '@/lib/base-path'
import type { ReplayData } from '@/types/claude'
import { ContextChart, type ContextMode } from './context-chart'
import { autocompactBand, buildContextMarks, buildContextSeries } from '@/lib/context-series'
import type { ContextLimits } from '@/lib/context-limits'
import { Skeleton } from '@/components/ui/skeleton'
import { Button } from '@/components/ui/button'
import { ChevronDown, ChevronRight } from 'lucide-react'

const CHART_HEIGHT = 180

const fetcher = (url: string) =>
  apiFetch(url).then(r => { if (!r.ok) throw new Error(`API error ${r.status}`); return r.json() })

interface Props {
  sessionId: string
  agentId: string
  color?: string
  onPointClick?(timeMs: number): void
}

export function AgentContextPanel({ sessionId, agentId, color = 'var(--viz-sky)', onPointClick }: Props) {
  const [open, setOpen] = useState(false)
  const [mode, setMode] = useState<ContextMode>('tokens')

  const { data, isLoading } = useSWR<ReplayData>(open ? `/api/sessions/${sessionId}/agents/${agentId}` : null, fetcher, { revalidateOnFocus: false })
  const { data: limitData } = useSWR<{ limits: ContextLimits }>(open ? '/api/context-limits' : null, fetcher, { revalidateOnFocus: false })

  const points = data ? buildContextSeries(data.turns, limitData?.limits ?? {}) : []
  const marks = data ? buildContextMarks(data.compactions, data.turns) : []
  const band = autocompactBand(marks, points)

  return (
    <div className="rounded-md border border-border">
      <div className="flex items-center justify-between gap-2 px-3 py-2">
        <button
          type="button"
          className="-mx-1.5 flex cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-1 text-sm font-medium outline-none transition-colors hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50"
          onClick={() => setOpen(o => !o)}
          aria-expanded={open}
        >
          {open
            ? <ChevronDown className="h-4 w-4 text-muted-foreground" aria-hidden />
            : <ChevronRight className="h-4 w-4 text-muted-foreground" aria-hidden />}
          Context size
        </button>
        <div className={`flex items-center gap-0.5 rounded-md border border-border p-0.5 ${open ? '' : 'invisible'}`}>
          <Button variant={mode === 'tokens' ? 'secondary' : 'ghost'} size="sm" className="h-6 px-2 text-xs" onClick={() => setMode('tokens')}>Tokens</Button>
          <Button variant={mode === 'pct' ? 'secondary' : 'ghost'} size="sm" className="h-6 px-2 text-xs" onClick={() => setMode('pct')}>% of limit</Button>
          <Button variant={mode === 'diff' ? 'secondary' : 'ghost'} size="sm" className="h-6 px-2 text-xs" onClick={() => setMode('diff')}>Diff</Button>
        </div>
      </div>
      {open && (
        <div className="px-2 pb-2">
          {isLoading && <Skeleton className="rounded-md" style={{ height: CHART_HEIGHT }} />}
          {!isLoading && data && (
            <ContextChart
              series={[{ key: agentId, label: 'This agent', color, points }]}
              marks={marks}
              band={band}
              mode={mode}
              xAxis="turn"
              height={CHART_HEIGHT}
              onPointClick={onPointClick ? (_key, p) => onPointClick(p.time) : undefined}
            />
          )}
        </div>
      )}
    </div>
  )
}
