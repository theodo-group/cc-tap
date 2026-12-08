// Claude Code writes one transcript line per content block of an API response
// (thinking, text, each tool_use), and every one of those lines repeats the
// response's `message.usage`. Early lines can even carry an intermediate
// snapshot, with a lower `output_tokens` than the final one.

import type { TranscriptLine } from '@/lib/transcript-line'

export type UsageFields = {
  input_tokens?: number
  output_tokens?: number
  cache_read_input_tokens?: number
  cache_creation_input_tokens?: number
  cache_creation?: { ephemeral_5m_input_tokens?: number; ephemeral_1h_input_tokens?: number } | null
  [other: string]: unknown
}

const FIELDS = ['input_tokens', 'output_tokens', 'cache_read_input_tokens', 'cache_creation_input_tokens'] as const
const SPLIT = ['ephemeral_5m_input_tokens', 'ephemeral_1h_input_tokens'] as const

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0)

export function responseKey(line: TranscriptLine): string | null {
  const id = line?.message?.id
  if (typeof id !== 'string' || id === '') return null
  return typeof line.requestId === 'string' && line.requestId ? `${id}:${line.requestId}` : id
}

export function maxUsage<T extends UsageFields>(a: T, b: T): T {
  const out: UsageFields = { ...a, ...b }
  for (const f of FIELDS) {
    if (a[f] !== undefined || b[f] !== undefined) out[f] = Math.max(num(a[f]), num(b[f]))
  }
  if (a.cache_creation || b.cache_creation) {
    const split: Record<string, number> = {}
    for (const f of SPLIT) split[f] = Math.max(num(a.cache_creation?.[f]), num(b.cache_creation?.[f]))
    out.cache_creation = split
  }
  return out as T
}

function growth(a: UsageFields, b: UsageFields): UsageFields {
  const out: UsageFields = {}
  for (const f of FIELDS) out[f] = Math.max(0, num(b[f]) - num(a[f]))
  if (b.cache_creation) {
    const split: Record<string, number> = {}
    for (const f of SPLIT) split[f] = Math.max(0, num(b.cache_creation[f]) - num(a.cache_creation?.[f]))
    out.cache_creation = split
  }
  return out
}

export function oneHourWrite(u: UsageFields | undefined): number {
  return num(u?.cache_creation?.ephemeral_1h_input_tokens)
}

export class ResponseTracker {
  private seen = new Map<string, UsageFields>()

  add(line: TranscriptLine, usage: UsageFields | undefined): { isNew: boolean; delta: UsageFields } {
    const current = usage ?? {}
    const key = responseKey(line)
    if (key === null) return { isNew: true, delta: current }
    const before = this.seen.get(key)
    if (!before) {
      this.seen.set(key, current)
      return { isNew: true, delta: current }
    }
    const merged = maxUsage(before, current)
    this.seen.set(key, merged)
    return { isNew: false, delta: growth(before, merged) }
  }
}

interface ResponseUsage {
  usage: UsageFields
  lastLineIndex: number
}

function responsesOf(lines: TranscriptLine[]): Map<string, ResponseUsage> {
  const responses = new Map<string, ResponseUsage>()
  lines.forEach((l, i) => {
    if (l?.type !== 'assistant' || !l.message?.usage) return
    const key = responseKey(l)
    if (key === null) return
    const before = responses.get(key)
    responses.set(key, {
      usage: before ? maxUsage(before.usage, l.message.usage) : l.message.usage,
      lastLineIndex: i,
    })
  })
  return responses
}

export function responseUsageByLastLine(lines: TranscriptLine[]): Map<number, UsageFields> {
  const byLine = new Map<number, UsageFields>()
  lines.forEach((l, i) => {
    if (l?.type === 'assistant' && l.message?.usage && responseKey(l) === null) byLine.set(i, l.message.usage)
  })
  for (const { usage, lastLineIndex } of responsesOf(lines).values()) byLine.set(lastLineIndex, usage)
  return byLine
}
