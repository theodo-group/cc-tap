'use client'

import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { AlertTriangle, Play, Share2 } from 'lucide-react'
import { apiFetch } from '@/lib/base-path'
import { TopBar } from '@/components/layout/top-bar'
import type { WrappedData } from '@/lib/wrapped'
import { wrappedSeason } from '@/lib/wrapped'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { WrappedStory, WrappedStyles } from '@/components/wrapped/story'
import { SharePanel } from '@/components/wrapped/share-panel'
import { Art } from '@/components/wrapped/art'
import { sound } from '@/components/wrapped/sound'

const fetcher = (url: string) =>
  apiFetch(url).then(r => { if (!r.ok) throw new Error(`API error ${r.status}`); return r.json() })

const seenKey = (year: number) => `cc-tap:wrapped-seen:${year}`

interface Playback {
  startAt: 'intro' | 'recap'
  /** Bumped on every replay so the story remounts from its first frame */
  run: number
}

export default function WrappedPage() {
  const currentYear = new Date().getFullYear()
  // In early January the story worth opening is still last year's.
  const [year, setYear] = useState(() => wrappedSeason(new Date()) ?? currentYear)
  const { data, error, isLoading } = useSWR<WrappedData>(`/api/wrapped?year=${year}`, fetcher)
  const [playback, setPlayback] = useState<Playback | null>(null)
  const hasData = Boolean(data && data.sessions > 0)

  // The first visit of a year plays on its own: the reveal is the feature.
  useEffect(() => {
    if (!hasData || localStorage.getItem(seenKey(year))) return
    const id = setTimeout(() => setPlayback(p => p ?? { startAt: 'intro', run: 0 }), 0)
    return () => clearTimeout(id)
  }, [hasData, year])

  function play(startAt: Playback['startAt']) {
    // This click is what lets the browser play the story's sound.
    sound.unlock()
    setPlayback(p => ({ startAt, run: (p?.run ?? 0) + 1 }))
  }

  function close() {
    localStorage.setItem(seenKey(year), '1')
    setPlayback(null)
  }

  const years = [currentYear, currentYear - 1]

  return (
    <div className="flex flex-col min-h-screen">
      <TopBar title="Wrapped" subtitle="Your year with Claude Code, one screen at a time" />
      <WrappedStyles />
      <div className="t-stagger-group p-6 space-y-6">

        <Tabs value={String(year)} onValueChange={v => setYear(Number(v))}>
          <TabsList>
            {years.map(y => <TabsTrigger key={y} value={String(y)}>{y}</TabsTrigger>)}
          </TabsList>
        </Tabs>

        {error && (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>Error loading stats: {String(error)}</AlertDescription>
          </Alert>
        )}

        {isLoading && <Skeleton className="h-[420px] w-full max-w-5xl rounded-3xl" />}

        {data && data.sessions === 0 && (
          <Alert>
            <Share2 className="h-4 w-4" />
            <AlertDescription>No sessions recorded in {year} yet.</AlertDescription>
          </Alert>
        )}

        {data && hasData && (
          <section
            className="relative max-w-5xl overflow-hidden rounded-3xl p-8 sm:p-12"
            style={{
              background: '#1c1917', color: '#fff7e6',
              '--wr-fg': '#fff7e6', '--wr-accent': '#fbbf24', '--wr-shadow': '#f97316', '--wr-cx': '80%',
            } as React.CSSProperties}
          >
            <div className="wr-pattern wr-p-burst" />
            <Art
              name="terminal"
              colors={{ ink: '#fff7e6', a: '#f97316', b: '#fbbf24', c: '#7c3aed' }}
              className="pointer-events-none absolute right-[8%] top-1/2 hidden h-[58%] w-auto -translate-y-1/2 rotate-6 lg:block"
            />

            <div className="relative flex flex-col gap-5">
              <p><span className="wr-kicker">claude code wrapped</span></p>
              <h2 className="wr-big" style={{ fontSize: 'clamp(4.5rem, 14vw, 11rem)' }}>{year}</h2>
              <p className="max-w-xl text-xl font-semibold leading-snug sm:text-2xl">
                A whole year of sessions went by. Find out what they add up to, and which kind of Claude Code user that makes you.
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <button type="button" className="wr-btn wr-btn-primary text-base" onClick={() => play('intro')}>
                  <Play className="size-4 fill-current" /> Play my Wrapped
                </button>
                <button type="button" className="wr-btn wr-btn-ghost" onClick={() => play('recap')}>
                  <Share2 className="size-4" /> Skip to the share card
                </button>
              </div>
              <p className="text-sm text-white/55">
                About two and a half minutes, with sound. Computed on this machine from your local history; nothing is uploaded.
              </p>
            </div>
          </section>
        )}
      </div>

      {data && hasData && playback && (
        <WrappedStory
          key={`${year}-${playback.run}`}
          data={data}
          startAt={playback.startAt}
          onClose={close}
          recap={<SharePanel data={data} onReplay={() => play('intro')} />}
        />
      )}
    </div>
  )
}
