'use client'

import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'

const TAPS_TO_OPEN = 10
const FAST_CLICK_WINDOW_MS = 600
const TAP_OPEN_DURATION_MS = 6000

export function SidebarLogo() {
  const [open, setOpen] = useState(false)
  const [wrapping, setWrapping] = useState(false)
  const clicks = useRef(0)
  const lastClickAt = useRef(0)
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => {
    if (closeTimer.current) clearTimeout(closeTimer.current)
  }, [])

  function handleClick() {
    if (open) return
    const now = Date.now()
    clicks.current = now - lastClickAt.current <= FAST_CLICK_WINDOW_MS ? clicks.current + 1 : 1
    lastClickAt.current = now
    if (clicks.current < TAPS_TO_OPEN) return

    clicks.current = 0
    setOpen(true)
    setWrapping(true)
    closeTimer.current = setTimeout(() => {
      setOpen(false)
      setWrapping(true)
    }, TAP_OPEN_DURATION_MS)
  }

  return (
    <span
      onClick={handleClick}
      onAnimationEnd={() => setWrapping(false)}
      className={cn(
        'relative inline-block rounded-md px-2.5 py-1.5 text-[12px] leading-snug tracking-[0.06em]',
        'whitespace-nowrap select-none cursor-pointer',
        'text-logo-ink',
        'bg-linear-to-b from-logo-glow/14 to-logo-glow/6',
        'ring-1 ring-inset ring-logo-glow/28 hover:ring-logo-glow/60',
        'shadow-[inset_0_1px_0_color-mix(in_srgb,var(--logo-highlight)_70%,transparent),0_1px_3px_color-mix(in_srgb,var(--logo-shade)_8%,transparent)]',
        'dark:from-logo-glow/18 dark:to-logo-glow/8 dark:ring-logo-glow/40',
        'dark:shadow-[inset_0_1px_0_color-mix(in_srgb,var(--logo-highlight)_6%,transparent),0_0_22px_-8px_color-mix(in_srgb,var(--logo-glow)_45%,transparent)]',
        '[-webkit-text-stroke:0.35px_color-mix(in_srgb,var(--logo-stroke)_35%,transparent)] dark:[-webkit-text-stroke:0.45px_var(--logo-stroke)]',
        'transition-[transform,filter,box-shadow] duration-150 ease-out',
        'active:scale-[0.92] active:translate-y-px active:brightness-95',
        'active:shadow-[inset_0_2px_3px_color-mix(in_srgb,var(--logo-shade)_18%,transparent)] dark:active:shadow-[inset_0_2px_4px_color-mix(in_srgb,var(--logo-shade)_50%,transparent)]',
        wrapping && 'cctap-wrap',
        open && 'text-logo-water-ink from-logo-water/20 to-logo-water/8 ring-logo-water/40 dark:from-logo-water/18 dark:to-logo-water/8 dark:ring-logo-water/40',
        open && '[-webkit-text-stroke:0] dark:[-webkit-text-stroke:0]',
      )}
      style={{ fontFamily: 'var(--font-press-start)' }}
    >
      <span
        className={cn(
          'inline-block',
          !open && 'dark:[text-shadow:0_1px_0_var(--logo-extrude),0_2px_0_var(--logo-extrude-deep),0_3px_6px_color-mix(in_srgb,var(--logo-shade)_35%,transparent)] [text-shadow:0_1px_0_color-mix(in_srgb,var(--logo-highlight)_40%,transparent)]',
        )}
      >
        {open ? (
          <span className="inline-flex items-center gap-2">
            <span>cc</span>
            <PixelTap />
          </span>
        ) : 'cc-tap'}
      </span>
    </span>
  )
}

const TAP_MAP = [
  '......Hhh.......',
  '.......h........',
  '...LLLLLLLL.....',
  '..L########D....',
  '..L#D....L##D...',
  '..L#D......L#D..',
  '..L#D......L#D..',
  '..L#D......###..',
  '..L#D......DDD..',
  '.L###D..........',
]
const TAP_FILL: Record<string, string> = {
  '#': 'fill-logo-tap',
  'L': 'fill-logo-tap-hi',
  'D': 'fill-logo-tap-lo',
  'H': 'fill-logo-tap-hi',
  'h': 'fill-logo-tap',
}

function pixels(rows: string[], pick: (c: string) => boolean) {
  const out: { x: number; y: number; c: string }[] = []
  rows.forEach((row, y) => [...row].forEach((c, x) => { if (c !== '.' && pick(c)) out.push({ x, y, c }) }))
  return out
}

function PixelTap() {
  const water = 'stroke-logo-water'
  const handle = pixels(TAP_MAP, c => c === 'H' || c === 'h')
  const body = pixels(TAP_MAP, c => c !== 'H' && c !== 'h')
  const STREAM_X = 12.5
  const STREAM_TOP = 9
  const STREAM_END = 20
  return (
    <svg
      role="img"
      aria-label="water tap"
      viewBox="0 0 16 10"
      width={26}
      height={16.25}
      shapeRendering="crispEdges"
      className="overflow-visible shrink-0"
    >
      <g className="cctap-handle">
        {handle.map(({ x, y, c }) => (
          <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" className={TAP_FILL[c]} />
        ))}
      </g>
      {body.map(({ x, y, c }) => (
        <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" className={TAP_FILL[c]} />
      ))}

      <g className="cctap-stream" fill="none" strokeLinecap="butt">
        <line x1={STREAM_X} y1={STREAM_TOP} x2={STREAM_X} y2={STREAM_END} strokeWidth="1.4" className={cn(water, 'opacity-45')} />
        <line
          x1={STREAM_X} y1={STREAM_TOP} x2={STREAM_X} y2={STREAM_END} strokeWidth="1.4"
          strokeDasharray="2.5 1.5"
          className={cn(water, 'cctap-flow')}
        />
        <line x1={STREAM_X - 0.45} y1={STREAM_TOP} x2={STREAM_X - 0.45} y2={STREAM_END - 2} strokeWidth="0.3" className="stroke-logo-highlight/70 dark:stroke-logo-highlight/60" />
      </g>

      <g className="cctap-splash">
        {[0, 0.6].map(delay => (
          <ellipse
            key={delay}
            cx={STREAM_X} cy={STREAM_END + 0.5} rx="1" ry="0.45"
            fill="none" strokeWidth="0.6"
            className={cn(water, 'cctap-ripple')}
            style={{ animationDelay: `${delay}s` }}
          />
        ))}
        <rect x={STREAM_X - 2.6} y={STREAM_END - 0.3} width="0.8" height="0.8" className="fill-logo-water cctap-splash-l" />
        <rect x={STREAM_X + 1.8} y={STREAM_END - 0.3} width="0.8" height="0.8" className="fill-logo-water cctap-splash-r" style={{ animationDelay: '0.35s' }} />
      </g>
    </svg>
  )
}
