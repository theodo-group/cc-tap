'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Gift, X } from 'lucide-react'
import { wrappedSeason } from '@/lib/wrapped'

const dismissedKey = (year: number) => `cc-tap:wrapped-promo-dismissed:${year}`
const seenKey = (year: number) => `cc-tap:wrapped-seen:${year}`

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

/** True during the season until this year's story has been watched: the
 *  sidebar marks its Wrapped entry with it. */
export function useWrappedUnseen(pathname: string): boolean {
  const year = useSeason()
  const [unseen, setUnseen] = useState(false)
  // Checked again on every navigation, so the mark goes once the story has played.
  useEffect(() => {
    const id = setTimeout(() => setUnseen(year !== null && !localStorage.getItem(seenKey(year))), 0)
    return () => clearTimeout(id)
  }, [year, pathname])
  return unseen
}

/** A strip across the top of every page, from December to mid-January, that
 *  sends people to their Wrapped. It goes away once dismissed or once the
 *  story has been watched, and never shows on the Wrapped page itself. */
export function WrappedPromoBanner({ pathname }: { pathname: string }) {
  const year = useSeason()
  const [hidden, setHidden] = useState(true)
  useEffect(() => {
    if (year === null) return
    const id = setTimeout(() => setHidden(Boolean(localStorage.getItem(dismissedKey(year)) || localStorage.getItem(seenKey(year)))), 0)
    return () => clearTimeout(id)
  }, [year, pathname])

  if (year === null || hidden || pathname.startsWith('/wrapped')) return null

  function dismiss() {
    if (year !== null) localStorage.setItem(dismissedKey(year), '1')
    setHidden(true)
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
