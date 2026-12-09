'use client'

import Link from 'next/link'
import useSWR from 'swr'
import { useEffect, useState } from 'react'
import { Gauge } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { UsageResponse } from '@/app/usage/page'
import { apiFetch } from '@/lib/base-path'

const fetcher = (url: string) => apiFetch(url).then(r => { if (!r.ok) throw new Error(); return r.json() })

function color(fraction: number) {
  if (fraction >= 0.9) return 'text-tap-bad'
  if (fraction >= 0.7) return 'text-tap-warn'
  return 'text-tap-good'
}

function useCountdown(resetMs: number | null | undefined) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!resetMs) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [resetMs])
  if (!resetMs) return null
  const s = Math.max(Math.floor((resetMs - now) / 1000), 0)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  return h > 0 ? `${h}h ${m}m` : `${m}m`
}

export function UsagePill() {
  const { data } = useSWR<UsageResponse>('/api/usage', fetcher, { refreshInterval: 10_000 })
  const block = data?.fiveHour
  const countdown = useCountdown(block?.resetMs)
  if (!data || !block) return null

  const open = block.startMs !== null
  const pct = block.fraction > 1 ? '100%+' : `${Math.round(block.fraction * 100)}%`

  return (
    <Link
      href="/usage"
      title="Estimated use of the 5-hour usage window, and the time until it resets"
      aria-label={open ? `5-hour usage window ${pct} used${countdown ? `, resets in ${countdown}` : ''}` : '5-hour usage window ready'}
      className="flex items-center gap-1.5 h-8 rounded-md border border-border px-2.5 text-xs hover:bg-accent transition-colors"
    >
      <Gauge className={cn('w-3.5 h-3.5', open ? color(block.fraction) : 'text-tap-good')} />
      {open ? (
        <>
          <span className="text-muted-foreground hidden lg:inline">5h block</span>
          <span className={cn('font-semibold tabular-nums', color(block.fraction))}>{pct}</span>
          {countdown && <span className="text-muted-foreground tabular-nums hidden md:inline">· resets in {countdown}</span>}
        </>
      ) : (
        <span className="text-tap-good font-medium">Ready</span>
      )}
    </Link>
  )
}
