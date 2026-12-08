'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { Gift, X } from 'lucide-react'
import { wrappedSeason } from '@/lib/wrapped'
import { readWrapped, subscribeWrapped, wrappedKeys, writeWrapped } from '@/lib/wrapped-storage'

/** The year to promote right now, or null outside the season. Null on the
 *  server and on the first client render, so the markup always hydrates. */
function useSeason(): number | null {
  const [year, setYear] = useState<number | null>(null)
  useEffect(() => {
    const id = setTimeout(() => setYear(wrappedSeason(new Date())), 0)
    return () => clearTimeout(id)
  }, [])
  return year
}

/** Whether a flag is stored, kept current as Wrapped writes it. False on the
 *  server and while hydrating. */
function useStoredFlag(key: string | null): boolean {
  return useSyncExternalStore(
    subscribeWrapped,
    () => key !== null && readWrapped(key) !== null,
    () => false,
  )
}

export function useWrappedUnseen(): boolean {
  const year = useSeason()
  const seen = useStoredFlag(year === null ? null : wrappedKeys.seen(year))
  return year !== null && !seen
}

export function WrappedPromoBanner({ pathname }: { pathname: string }) {
  const year = useSeason()
  const seen = useStoredFlag(year === null ? null : wrappedKeys.seen(year))
  const dismissed = useStoredFlag(year === null ? null : wrappedKeys.promoDismissed(year))

  if (year === null || seen || dismissed || pathname.startsWith('/wrapped')) return null

  function dismiss() {
    if (year !== null) writeWrapped(wrappedKeys.promoDismissed(year), '1')
  }

  return (
    <div className="relative flex flex-wrap items-center justify-center gap-x-3 gap-y-1 bg-[#1c1917] px-10 py-2.5 text-center text-sm text-[#fff7e6]">
      <Gift className="size-4 shrink-0 text-[#fbbf24]" aria-hidden />
      <span>
        <span className="font-bold">Your {year} Wrapped is ready.</span>{' '}
        <span className="text-white/70">Your year with Claude Code, one screen at a time, and a rank at the end.</span>
      </span>
      <Link
        href="/wrapped"
        className="rounded-full bg-[#fbbf24] px-3 py-1 text-xs font-bold text-[#1c1917] transition-transform hover:scale-105"
      >
        Play it
      </Link>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={dismiss}
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-white/50 transition-colors hover:text-white"
      >
        <X className="size-4" />
      </button>
    </div>
  )
}
