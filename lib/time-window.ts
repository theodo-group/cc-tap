import type { AgentTimeline } from '@/types/claude'
import { buildCompressedScale, type Interval } from '@/lib/time-scale'

export interface TimeWindow { from: number; to: number }

export function normalizeWindow(a: number, b: number): TimeWindow {
  return { from: Math.min(a, b), to: Math.max(a, b) }
}

const MINUTE_MS = 60_000

export function snapToBoundInSameMinute(pickedMinute: number, bound: number | undefined): number {
  if (bound === undefined) return pickedMinute
  return Math.floor(pickedMinute / MINUTE_MS) === Math.floor(bound / MINUTE_MS) ? bound : pickedMinute
}

export function inWindow(timestamp: string | number, w: TimeWindow | null): boolean {
  if (!w) return true
  const t = typeof timestamp === 'number' ? timestamp : new Date(timestamp).getTime()
  return t >= w.from && t <= w.to
}

export function intersectsWindow(start: string | number, end: string | number, w: TimeWindow | null): boolean {
  if (!w) return true
  const s = typeof start === 'number' ? start : new Date(start).getTime()
  const e = typeof end === 'number' ? end : new Date(end).getTime()
  return s <= w.to && e >= w.from
}

function parseInstant(value: string | null): number {
  if (value === null) return NaN
  if (/^-?\d+$/.test(value)) return Number(value)
  return Date.parse(value)
}

export function windowFromSearch(search: string): TimeWindow | null {
  const p = new URLSearchParams(search)
  const from = parseInstant(p.get('from'))
  const to = parseInstant(p.get('to'))
  if (Number.isNaN(from) || Number.isNaN(to)) return null
  return normalizeWindow(from, to)
}

export function windowToSearch(search: string, w: TimeWindow | null): string {
  const p = new URLSearchParams(search)
  if (w) {
    p.set('from', new Date(w.from).toISOString())
    p.set('to', new Date(w.to).toISOString())
  } else {
    p.delete('from'); p.delete('to')
  }
  const s = p.toString()
  return s ? `?${s}` : ''
}

const ms = (iso: string) => new Date(iso).getTime()

export function timelineIntervals(timeline: AgentTimeline): Interval[] {
  return [
    ...timeline.orchestrator.busy.map(s => ({ start: ms(s.start), end: ms(s.end) })),
    ...timeline.orchestrator.prompts.map(p => ({ start: ms(p.timestamp), end: ms(p.timestamp) + 60_000 })),
    ...timeline.agents.map(a => ({ start: ms(a.start), end: ms(a.end) })),
  ]
}

export function activityBlocks(timeline: AgentTimeline, gapThresholdMs: number): Interval[] {
  return buildCompressedScale(timelineIntervals(timeline), gapThresholdMs, 0).blocks.map(b => ({ start: b.start, end: b.end }))
}
