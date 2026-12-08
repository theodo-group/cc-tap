'use client'

import { useEffect, useRef } from 'react'
import { cn } from '@/lib/utils'

interface AnimatedNumberProps {
  value: number
  format?: (n: number) => string
  duration?: number
  className?: string
}

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3)

export function AnimatedNumber({
  value,
  format = n => Math.round(n).toLocaleString(),
  duration = 650,
  className,
}: AnimatedNumberProps) {
  const textRef = useRef<HTMLSpanElement>(null)
  const fromRef = useRef(0)
  const rafRef = useRef<number | null>(null)
  const startedRef = useRef(false)
  const formatRef = useRef(format)

  useEffect(() => {
    formatRef.current = format
  })

  useEffect(() => {
    const el = textRef.current
    const write = (n: number) => {
      if (el) el.textContent = formatRef.current(n)
    }
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const to = value
    const from = startedRef.current ? fromRef.current : 0
    startedRef.current = true

    if (reduce || from === to) {
      write(to)
      fromRef.current = to
      return
    }

    const start = performance.now()
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration)
      const current = t < 1 ? from + (to - from) * easeOutCubic(t) : to
      write(current)
      fromRef.current = current
      if (t < 1) rafRef.current = requestAnimationFrame(tick)
    }
    rafRef.current = requestAnimationFrame(tick)

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [value, duration])

  return (
    <span className={cn('tabular-nums', className)}>
      <span ref={textRef} aria-hidden="true" suppressHydrationWarning>
        {format(value)}
      </span>
      <span className="sr-only">{format(value)}</span>
    </span>
  )
}
