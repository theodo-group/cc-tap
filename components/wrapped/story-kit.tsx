'use client'

import { createContext, useEffect, useState } from 'react'
import { createStoryClock } from '@/lib/story-clock'
import { sound, type Sfx } from '@/components/wrapped/sound'

// What every slide is built from: the story clock, the timing helpers and the
// small pieces a slide is assembled out of.

/** When the slide's content starts, after its transition and teaser line. */
export const AFTER_TEASER = 2250

export const delay = (ms: number) => ({ '--d': `${ms}ms` }) as React.CSSProperties

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

// ─── Story time ─────────────────────────────────────────────────────────────

/** The clock every slide runs on: it stands still while the story is paused,
 *  so a reveal paused half-way picks up where it stopped. One story plays at
 *  a time, hence one clock. */
export const storyClock = createStoryClock()
export const { later, every } = storyClock

export function CountUp({ to, format, startAt, duration = 1300 }: {
  to: number; format: (n: number) => string; startAt: number; duration?: number
}) {
  const [value, setValue] = useState(() => (prefersReducedMotion() ? to : 0))
  useEffect(() => {
    if (prefersReducedMotion()) return
    let raf = 0
    const t0 = storyClock.now() + startAt
    const tick = () => {
      const p = Math.min(1, Math.max(0, (storyClock.now() - t0) / duration))
      // easeOutExpo: races up, then settles on the final figure
      setValue(to * (p === 1 ? 1 : 1 - Math.pow(2, -10 * p)))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [to, startAt, duration])
  return <>{format(value)}</>
}

export function Teaser({ children }: { children: React.ReactNode }) {
  return (
    <div className="wr-teaser" aria-hidden>
      <p className="wr-teaser-text">{children}</p>
    </div>
  )
}

/** Play a sound `at` milliseconds after the component mounts. */
function useCue(name: Sfx, at: number, n = 0) {
  useEffect(() => {
    return later(() => sound.play(name, n), at)
  }, [name, at, n])
}

export function Punch({ at, children }: { at: number; children: React.ReactNode }) {
  useCue('punch', at)
  return <div className="wr-punch wr-in" style={delay(at)}><span>{children}</span></div>
}

const CONFETTI_COLORS = ['#bef264', '#f472b6', '#fbbf24', '#38bdf8', '#fff7e6', '#f97316']

/** A one-shot burst. Positions come from the index, so renders stay pure. */
export function Confetti({ count = 40, at = 0 }: { count?: number; at?: number }) {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className="wr-confetti"
          style={{
            left: `${(i * 37) % 100}%`,
            background: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
            '--d': `${at + ((i * 53) % 700)}ms`,
            '--x': `${((i * 29) % 30) - 15}vmin`,
            '--r': `${360 + ((i * 97) % 540)}deg`,
          } as React.CSSProperties}
        />
      ))}
    </div>
  )
}

/** Lets a slide hold auto-advance while it waits for the viewer. The story clock keeps running. */
export const HoldContext = createContext<(held: boolean) => void>(() => {})
