'use client'

import { useMemo, useState } from 'react'
import useSWR from 'swr'
import { format } from 'date-fns'
import { X } from 'lucide-react'
import { apiFetch } from '@/lib/base-path'
import { Button } from '@/components/ui/button'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { DateRangePicker, type DateRange } from '@/components/ui/date-range-picker'
import { DateTimePicker } from '@/components/ui/date-time-picker'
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

const ClearButton = ({ onClick }: { onClick: () => void }) => (
  <Button variant="ghost" size="icon-xs" className="text-muted-foreground hover:text-foreground" title="Clear time window" onClick={onClick}>
    <X />
  </Button>
)

export function TimeWindowFilter({ window: w, mode, onChange }: Props) {
  const [draft, setDraft] = useState<DateRange>({})
  const { data: rateLimitData } = useSWR<{ windows: RateLimitWindow[] }>(
    mode === '5h' ? '/api/rate-limit-windows' : null,
    fetcher,
    { refreshInterval: 60_000 },
  )
  const rateLimitWindows = rateLimitData?.windows ?? []

  const dateValue: DateRange = useMemo(() => {
    if (draft.from && !draft.to) return draft
    if (w) return { from: new Date(w.from), to: new Date(w.to) }
    return {}
  }, [draft, w])

  const selectedKnown = w ? rateLimitWindows.find(k => k.inferred_start === w.from && k.reset === w.to) : undefined

  function setMode(next: TimeWindowMode) {
    if (next === mode) return
    setDraft({})
    if (next === '5h' && w) {
      const from = floorMinute(w.from)
      onChange({ from, to: from + FIVE_HOURS_MS }, next)
    } else if (next === 'dates' && w) {
      onChange({ from: startOfDay(new Date(w.from)), to: endOfDay(new Date(w.to)) }, next)
    } else {
      onChange(null, next)
    }
  }

  function clear() {
    setDraft({})
    onChange(null, mode)
  }

  function setStart(from: number) {
    onChange({ from, to: from + FIVE_HOURS_MS }, '5h')
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Tabs value={mode} onValueChange={v => setMode(v as TimeWindowMode)}>
        <TabsList>
          <TabsTrigger value="dates">Dates</TabsTrigger>
          <TabsTrigger value="5h">5 hours</TabsTrigger>
        </TabsList>
      </Tabs>

      {mode === 'dates' && (
        <>
          <DateRangePicker
            align="start"
            placeholder="Pick two dates"
            value={dateValue}
            onChange={range => {
              if (range.from && range.to) {
                setDraft({})
                onChange({ from: startOfDay(range.from), to: endOfDay(range.to) }, 'dates')
              } else {
                setDraft(range)
              }
            }}
          />
          {w && <ClearButton onClick={clear} />}
        </>
      )}

      {mode === '5h' && (
        <>
          <span className="text-[13px] text-muted-foreground">from</span>
          <DateTimePicker value={w ? w.from : null} onChange={setStart} placeholder="Pick a start time" />
          <span className="text-[13px] text-muted-foreground font-mono">
            → {w ? format(w.to, 'MMM d HH:mm') : '+5h'}
          </span>
          {w && <ClearButton onClick={clear} />}
          <Button variant="outline" size="sm" onClick={() => setStart(floorMinute(Date.now() - FIVE_HOURS_MS))}>
            Last 5h
          </Button>
          {rateLimitWindows.length > 0 && (
            <Select
              value={selectedKnown ? String(selectedKnown.reset) : ''}
              onValueChange={v => {
                const k = rateLimitWindows.find(x => String(x.reset) === v)
                if (k) onChange({ from: k.inferred_start, to: k.reset }, '5h')
              }}
            >
              <SelectTrigger size="sm" className="w-auto text-[13px]">
                <SelectValue placeholder="5h limit reached…" />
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
        </>
      )}

    </div>
  )
}
