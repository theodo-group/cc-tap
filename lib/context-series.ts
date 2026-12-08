import type { CompactionEvent, ReplayTurn } from '@/types/claude'
import { contextLimit, type ContextLimits } from '@/lib/context-limits'
import { isSyntheticModel } from '@/lib/pricing'

export interface ContextPoint {
  assistantOrdinal: number
  time: number
  uuid: string
  tokens: number
  pct: number
  limit: number
  model?: string
}

export interface ContextMark {
  assistantOrdinal: number
  time: number
  uuid: string
  trigger: 'auto' | 'manual'
  pre_tokens: number
}

export interface AutocompactBand {
  fromTokens: number
  toTokens: number
  fromPct: number
  toPct: number
}

export function buildContextSeries(turns: readonly ReplayTurn[], limits: ContextLimits): ContextPoint[] {
  const points: ContextPoint[] = []
  let ordinal = 0
  turns.forEach(t => {
    if (t.type !== 'assistant') return
    ordinal++
    if (!t.usage || isSyntheticModel(t.model)) return
    // All three are disjoint parts of one prompt. Leaving cache_creation out
    // makes a cold cache — after a /login, a resume, a model switch — look like
    // the context collapsed, when the same tokens were only written instead of
    // read.
    const tokens = (t.usage.input_tokens ?? 0)
      + (t.usage.cache_read_input_tokens ?? 0)
      + (t.usage.cache_creation_input_tokens ?? 0)
    const limit = contextLimit(t.model, limits)
    points.push({
      assistantOrdinal: ordinal,
      time: new Date(t.timestamp).getTime(),
      uuid: t.uuid,
      tokens,
      pct: limit > 0 ? (tokens / limit) * 100 : 0,
      limit,
      model: t.model,
    })
  })
  return points
}

const HALFWAY_TO_NEXT_TURN = 0.5

export function buildContextMarks(
  compactions: readonly CompactionEvent[],
  turns: readonly ReplayTurn[] = [],
): ContextMark[] {
  const ordinalBefore: number[] = []
  let ordinal = 0
  for (const t of turns) {
    ordinalBefore.push(ordinal)
    if (t.type === 'assistant') ordinal++
  }
  return compactions.map(c => ({
    assistantOrdinal: (ordinalBefore[c.turn_index] ?? ordinal) + HALFWAY_TO_NEXT_TURN,
    time: new Date(c.timestamp).getTime(),
    uuid: c.uuid,
    trigger: c.trigger,
    pre_tokens: c.pre_tokens,
  }))
}

export function autocompactBand(
  marks: readonly ContextMark[],
  points: readonly ContextPoint[],
): AutocompactBand | null {
  const sizes = marks.map(m => m.pre_tokens).filter(n => n > 0)
  if (sizes.length === 0) return null
  const fromTokens = Math.min(...sizes)
  const toTokens = Math.max(...sizes)
  const limitAt = (tokens: number) => {
    const near = points.filter(p => p.tokens <= tokens).pop() ?? points[0]
    return near?.limit ?? 0
  }
  const fl = limitAt(fromTokens)
  const tl = limitAt(toTokens)
  return {
    fromTokens,
    toTokens,
    fromPct: fl > 0 ? (fromTokens / fl) * 100 : 0,
    toPct: tl > 0 ? (toTokens / tl) * 100 : 0,
  }
}

export function deltaPoints(points: readonly ContextPoint[]): Array<ContextPoint & { delta: number }> {
  const out: Array<ContextPoint & { delta: number }> = []
  for (let i = 1; i < points.length; i++) {
    out.push({ ...points[i], delta: points[i].tokens - points[i - 1].tokens })
  }
  return out
}

export function pointsInWindow(points: readonly ContextPoint[], from?: number, to?: number): ContextPoint[] {
  if (from === undefined || to === undefined) return [...points]
  return points.filter(p => p.time >= from && p.time <= to)
}
