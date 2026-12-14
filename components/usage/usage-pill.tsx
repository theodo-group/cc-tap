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

function fill(fraction: number) {
  if (fraction >= 0.9) return 'bg-tap-bad'
  if (fraction >= 0.7) return 'bg-tap-warn'
  return 'bg-tap-good'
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
      className="-mx-2 flex h-7 items-center gap-2 rounded-md px-2 text-xs transition-colors hover:bg-foreground/10"
    >
      <Gauge className={cn('w-3.5 h-3.5', open ? color(block.fraction) : 'text-tap-good')} />
      {open ? (
        <>
          <span className={cn('font-semibold tabular-nums', color(block.fraction))}>{pct} used</span>
          <span aria-hidden className="hidden h-1.5 w-24 overflow-hidden rounded-full bg-foreground/10 sm:block">
            <span className={cn('block h-full rounded-full', fill(block.fraction))} style={{ width: `${Math.min(block.fraction, 1) * 100}%` }} />
          </span>
          <span className="text-muted-foreground tabular-nums">
            <span className="hidden md:inline">5h block</span>
            {countdown && <><span className="hidden md:inline"> · </span>resets in {countdown}</>}
          </span>
        </>
      ) : (
        <span className="text-tap-good font-medium">Ready</span>
      )}
    </Link>
  )
}
