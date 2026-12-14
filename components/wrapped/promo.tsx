'use client'

import { useEffect, useState, useSyncExternalStore } from 'react'
import Link from 'next/link'
import { Gift, X } from 'lucide-react'
import { wrappedSeason } from '@/lib/wrapped'
import { readWrapped, subscribeWrapped, wrappedKeys, writeWrapped } from '@/lib/wrapped-storage'

export function useWrappedSeason(): number | null {
  const [year, setYear] = useState<number | null>(null)
  useEffect(() => {
    const id = setTimeout(() => setYear(wrappedSeason(new Date())), 0)
    return () => clearTimeout(id)
  }, [])
  return year
}

function useStoredFlag(key: string | null): boolean {
  return useSyncExternalStore(
    subscribeWrapped,
    () => key !== null && readWrapped(key) !== null,
    () => false,
  )
}

export function useWrappedUnseen(): boolean {
  const year = useWrappedSeason()
  const seen = useStoredFlag(year === null ? null : wrappedKeys.seen(year))
  return year !== null && !seen
}

export function WrappedPromoBanner({ pathname }: { pathname: string }) {
  const year = useWrappedSeason()
  const seen = useStoredFlag(year === null ? null : wrappedKeys.seen(year))
  const dismissed = useStoredFlag(year === null ? null : wrappedKeys.promoDismissed(year))

  if (year === null || seen || dismissed || pathname.startsWith('/wrapped')) return null

  function dismiss() {
    if (year !== null) writeWrapped(wrappedKeys.promoDismissed(year), '1')
  }

  return (
    <div className="relative flex flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-tap-line bg-tap-accent-wash px-10 py-2.5 text-center text-sm text-tap-ink">
      <Gift className="size-4 shrink-0 text-primary" aria-hidden />
      <span>
        <span className="font-bold">Your {year} Wrapped is ready.</span>{' '}
        <span className="text-tap-ink-2">Your year with Claude Code, one screen at a time, and a rank at the end.</span>
      </span>
      <Link
        href="/wrapped"
        className="rounded-full bg-primary px-3 py-1 text-xs font-bold text-primary-foreground transition-[background-color,scale] duration-150 hover:bg-primary/85 active:scale-[0.97]"
      >
        Play it
      </Link>
      <button
        type="button"
        aria-label="Dismiss the Wrapped banner"
        onClick={dismiss}
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-tap-ink-2 transition-colors hover:text-tap-ink"
      >
        <X className="size-4" />
      </button>
    </div>
  )
}
