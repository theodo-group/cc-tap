'use client'

import { useMemo, useState } from 'react'
import useSWR from 'swr'
import { format } from 'date-fns'
import { CalendarDays, ChevronDown, X } from 'lucide-react'
import { apiFetch } from '@/lib/base-path'
import { Button } from '@/components/ui/button'
import { RangeToggle } from '@/components/tap/range-toggle'
import { DateRangeCalendar, type DateRange } from '@/components/ui/date-range-picker'
import { DateTimeFields } from '@/components/ui/date-time-picker'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import type { TimeWindow } from '@/lib/time-window'
import type { RateLimitWindow } from '@/types/claude'

export type TimeWindowMode = 'dates' | '5h'

export const FIVE_HOURS_MS = 5 * 60 * 60 * 1000

interface Props {
  window: TimeWindow | null
  mode: TimeWindowMode
  onChange: (window: TimeWindow | null, mode: TimeWindowMode) => void
}

const fetcher = (url: string) => apiFetch(url).then(r => r.json())

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}
/** Last ms of the local calendar day; built from the next midnight so DST
 *  days (23h / 25h) are not off by an hour */
function endOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() - 1
}

function floorMinute(t: number): number {
  return Math.floor(t / 60_000) * 60_000
}

const MODE_OPTIONS: Array<{ value: TimeWindowMode; label: string }> = [
  { value: 'dates', label: 'Date range' },
  { value: '5h', label: '5-hour block' },
]

function windowLabel(w: TimeWindow | null, mode: TimeWindowMode): string {
  if (!w) return 'All time'
  if (mode === '5h') return `${format(w.from, 'MMM d, HH:mm')} → ${format(w.to, 'HH:mm')}`
  const sameDay = startOfDay(new Date(w.from)) === startOfDay(new Date(w.to))
  return sameDay ? format(w.from, 'MMM d, yyyy') : `${format(w.from, 'MMM d')} – ${format(w.to, 'MMM d, yyyy')}`
}

export function TimeWindowFilter({ window: w, mode, onChange }: Props) {
  const [open, setOpen] = useState(false)
  const { data: rateLimitData } = useSWR<{ windows: RateLimitWindow[] }>(
    open && mode === '5h' ? '/api/rate-limit-windows' : null,
    fetcher,
    { refreshInterval: 60_000 },
  )
  const rateLimitWindows = rateLimitData?.windows ?? []

  const dateValue: DateRange = useMemo(
    () => (w ? { from: new Date(w.from), to: new Date(w.to) } : {}),
    [w],
  )

  const selectedKnown = w ? rateLimitWindows.find(k => k.inferred_start === w.from && k.reset === w.to) : undefined

  function setMode(next: TimeWindowMode) {
    if (next === mode) return
    if (next === '5h' && w) {
      const from = floorMinute(w.from)
      onChange({ from, to: from + FIVE_HOURS_MS }, next)
    } else if (next === 'dates' && w) {
      onChange({ from: startOfDay(new Date(w.from)), to: endOfDay(new Date(w.to)) }, next)
    } else {
      onChange(null, next)
    }
  }

  function setStart(from: number) {
    onChange({ from, to: from + FIVE_HOURS_MS }, '5h')
  }

  return (
    <div className="flex items-center gap-1">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            aria-label={`Time window: ${windowLabel(w, mode)}`}
            className={cn(
              'h-8 gap-2 text-[13px] font-normal shadow-none [font-variant-numeric:tabular-nums]',
              w && 'border-primary/50 bg-primary/10 font-medium hover:bg-primary/15 dark:border-primary/50 dark:bg-primary/15 dark:hover:bg-primary/20',
            )}
          >
            <CalendarDays className="size-3.5 text-muted-foreground" aria-hidden />
            {windowLabel(w, mode)}
            <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto p-0">
          <div className="border-b border-border p-2">
            <RangeToggle label="Time window" value={mode} onChange={setMode} options={MODE_OPTIONS} />
          </div>

          {mode === 'dates' && (
            <DateRangeCalendar
              value={dateValue}
              onChange={range => { onChange({ from: startOfDay(range.from), to: endOfDay(range.to) }, 'dates'); setOpen(false) }}
            />
          )}

          {mode === '5h' && (
            <>
              <DateTimeFields value={w ? w.from : null} onChange={setStart} />
              <div className="flex flex-col gap-2 border-t border-border p-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="px-1 text-[12px] text-muted-foreground [font-variant-numeric:tabular-nums]">
                    {w ? `Ends ${format(w.to, 'MMM d, HH:mm')}` : 'Five hours from the start you pick'}
                  </span>
                  <Button variant="outline" size="sm" onClick={() => setStart(floorMinute(Date.now() - FIVE_HOURS_MS))}>
                    Last 5h
                  </Button>
                </div>
                {rateLimitWindows.length > 0 && (
                  <Select
                    value={selectedKnown ? String(selectedKnown.reset) : ''}
                    onValueChange={v => {
                      const k = rateLimitWindows.find(x => String(x.reset) === v)
                      if (k) onChange({ from: k.inferred_start, to: k.reset }, '5h')
                    }}
                  >
                    <SelectTrigger size="sm" className="w-full text-[13px]">
                      <SelectValue placeholder="A block where the 5h limit was reached…" />
                    </SelectTrigger>
                    <SelectContent>
                      {rateLimitWindows.map(k => (
                        <SelectItem key={k.reset} value={String(k.reset)} className="font-mono text-[12px]">
                          {format(k.first_hit_at, 'd MMM')} · {format(k.inferred_start, 'HH:mm')} → {format(k.reset, 'HH:mm')} · limit reached {format(k.first_hit_at, 'HH:mm')}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            </>
          )}
        </PopoverContent>
      </Popover>
      {w && (
        <Button
          variant="ghost"
          size="icon-xs"
          className="text-muted-foreground hover:text-foreground"
          aria-label="Clear the time window and show all sessions"
          title="Show all sessions"
          onClick={() => onChange(null, mode)}
        >
          <X />
        </Button>
      )}
    </div>
  )
}
