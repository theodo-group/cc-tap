'use client'

import { Suspense, useCallback, useMemo } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import useSWR from 'swr'
import { apiFetch } from '@/lib/base-path'
import { TopBar } from '@/components/layout/top-bar'
import { SessionTable } from '@/components/sessions/session-table'
import { TimeWindowFilter, FIVE_HOURS_MS, type TimeWindowMode } from '@/components/sessions/time-window-filter'
import { Skeleton } from '@/components/ui/skeleton'
import { windowFromSearch, windowToSearch, type TimeWindow } from '@/lib/time-window'
import type { SessionsResponse } from '@/types/claude'
import { pluralize } from '@/lib/decode'

const fetcher = (url: string) =>
  apiFetch(url).then(r => { if (!r.ok) throw new Error(`API error ${r.status}`); return r.json() })

function modeFromSearch(search: string, w: TimeWindow | null): TimeWindowMode {
  const m = new URLSearchParams(search).get('mode')
  if (m === '5h' || m === 'dates') return m
  return w && w.to - w.from === FIVE_HOURS_MS ? '5h' : 'dates'
}

function SessionsPageInner() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const search = searchParams.toString()

  const window = useMemo(() => windowFromSearch(search), [search])
  const mode = useMemo(() => modeFromSearch(search, window), [search, window])

  const setWindow = useCallback((w: TimeWindow | null, m: TimeWindowMode) => {
    const p = new URLSearchParams(windowToSearch(search, w))
    p.set('mode', m)
    router.replace(`${pathname}?${p.toString()}`, { scroll: false })
  }, [search, pathname, router])

  const apiKey = `/api/sessions${windowToSearch('', window)}`
  const { data, error, isLoading } = useSWR<SessionsResponse>(apiKey, fetcher, {
    refreshInterval: 5_000,
    keepPreviousData: true,
  })

  return (
    <div className="flex flex-col min-h-screen">
      <TopBar
        title="Sessions"
        subtitle={data ? `${data.total.toLocaleString()} ${pluralize(data.total, 'session')} ${data.window_summary ? 'in this time window' : 'in all'}` : 'Loading…'}
      />
      <div className="p-6 space-y-3">
        {error && (
          <p className="text-tap-bad text-sm">Could not load sessions: {String(error)}</p>
        )}
        {isLoading && !data && (
          <div className="space-y-2">
            {Array.from({ length: 8 }).map((_, i) => (
              <Skeleton key={i} className="h-10 rounded-sm" />
            ))}
          </div>
        )}
        {!data && error && <TimeWindowFilter window={window} mode={mode} onChange={setWindow} />}
        {data && (
          <SessionTable
            sessions={data.sessions}
            windowSummary={data.window_summary}
            timeWindowFilter={<TimeWindowFilter window={window} mode={mode} onChange={setWindow} />}
          />
        )}
      </div>
    </div>
  )
}

export default function SessionsPage() {
  // useSearchParams needs a Suspense boundary for the static shell
  return (
    <Suspense fallback={null}>
      <SessionsPageInner />
    </Suspense>
  )
}
