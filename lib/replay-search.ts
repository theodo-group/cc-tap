import type { ReplayTurn } from '@/types/claude'
import { findTerm, fold, foldText, matchesAny, searchTerms, type SearchOptions } from '@/lib/search-query'
import { toolCallHeaderText, toolInputJson, toolResultShownText } from '@/lib/tool-display'

export type { SearchOptions } from '@/lib/search-query'

export type SearchPart = 'text' | 'thinking' | `call:${string}` | `input:${string}` | `result:${string}`

export const callPart = (toolUseId: string): SearchPart => `call:${toolUseId}`
export const inputPart = (toolUseId: string): SearchPart => `input:${toolUseId}`
export const resultPart = (toolUseId: string): SearchPart => `result:${toolUseId}`

export interface ReplayHit {
  index: number
  uuid: string
}

export interface ReplayOccurrence extends ReplayHit {
  part: SearchPart
  ordinal: number
}

export const MAX_OCCURRENCES = 10_000

interface TurnPart {
  part: SearchPart
  text: string
}

export function turnParts(turn: ReplayTurn): TurnPart[] {
  const parts: TurnPart[] = turn.type === 'user'
    ? [
        { part: 'text', text: turn.text ?? '' },
        ...(turn.tool_results ?? []).map(r => ({ part: resultPart(r.tool_use_id), text: toolResultShownText(r.content, r.is_error) })),
      ]
    : [
        { part: 'thinking', text: turn.thinking_text ?? '' },
        ...(turn.tool_calls ?? []).flatMap(c => [
          { part: callPart(c.id), text: toolCallHeaderText(c) },
          { part: inputPart(c.id), text: toolInputJson(c) },
        ]),
        { part: 'text', text: turn.text ?? '' },
      ]
  return parts.filter(p => p.text)
}

export interface FoldedTurns {
  texts: readonly string[]
  partStarts: readonly (readonly number[])[]
}

function foldTurns(turns: readonly ReplayTurn[], foldPart: (text: string) => string): FoldedTurns {
  const texts: string[] = []
  const partStarts: number[][] = []
  for (const turn of turns) {
    let text = ''
    const starts: number[] = []
    for (const { text: raw } of turnParts(turn)) {
      if (text) text += ' '
      starts.push(text.length)
      text += foldPart(raw)
    }
    texts.push(text)
    partStarts.push(starts)
  }
  return { texts, partStarts }
}

export interface ReplayIndex {
  uuids: readonly string[]
  parts: readonly (readonly SearchPart[])[]
  lowered: FoldedTurns
  cased?: FoldedTurns
  refold: () => FoldedTurns
  previousSearch?: PreviousSearch
}

export function buildReplayIndex(turns: readonly ReplayTurn[]): ReplayIndex {
  return {
    uuids: turns.map(t => t.uuid),
    parts: turns.map(t => turnParts(t).map(p => p.part)),
    lowered: foldTurns(turns, text => foldText(text)),
    refold: () => foldTurns(turns, fold),
  }
}

function ensureCasedTexts(index: ReplayIndex): FoldedTurns {
  return (index.cased ??= index.refold())
}

function releaseCasedTexts(index: ReplayIndex): void {
  index.cased = undefined
}

function foldedFor(index: ReplayIndex, caseSensitive: boolean): FoldedTurns {
  if (caseSensitive) return ensureCasedTexts(index)
  releaseCasedTexts(index)
  return index.lowered
}

export interface PreviousSearch {
  query: string
  options: SearchOptions
  hits: readonly ReplayHit[]
}

export function narrowsFrom(previous: PreviousSearch | undefined, query: string, options: SearchOptions): boolean {
  if (!previous || !options.exact || !previous.options.exact) return false
  if ((options.caseSensitive ?? false) !== (previous.options.caseSensitive ?? false)) return false
  if (!previous.query || !query.startsWith(previous.query)) return false
  return true
}

export function searchIndex(
  index: ReplayIndex,
  query: string,
  options: SearchOptions = {},
): ReplayHit[] {
  const { caseSensitive = false, exact = false } = options
  const terms = searchTerms(query, options)
  if (terms.length === 0) return []

  const { texts } = foldedFor(index, caseSensitive)
  const hits: ReplayHit[] = []
  const look = (i: number) => {
    const text = texts[i]
    if (!text) return
    for (const term of terms) if (!findTerm(text, term, exact)) return
    hits.push({ index: i, uuid: index.uuids[i] })
  }

  const previous = index.previousSearch
  if (previous && narrowsFrom(previous, query, options)) for (const h of previous.hits) look(h.index)
  else for (let i = 0; i < texts.length; i++) look(i)

  index.previousSearch = { query, options, hits }
  return hits
}

function partAt(starts: readonly number[], at: number): number {
  let lo = 0
  let hi = starts.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (starts[mid] <= at) lo = mid
    else hi = mid - 1
  }
  return lo
}

/** Every place the query's terms appear, turn by turn and part by part in the
 *  order a turn card shows its parts. `ordinal` counts the occurrences inside
 *  one part, in text order. Past `budget`, a turn adds only its first one. */
export function listOccurrences(
  index: ReplayIndex,
  hits: readonly ReplayHit[],
  query: string,
  options: SearchOptions = {},
  budget = MAX_OCCURRENCES,
): ReplayOccurrence[] {
  const terms = searchTerms(query, options)
  if (terms.length === 0) return []
  const { texts, partStarts } = foldedFor(index, options.caseSensitive ?? false)
  const out: ReplayOccurrence[] = []
  for (const { index: i, uuid } of hits) {
    const text = texts[i]
    const starts = partStarts[i]
    const parts = index.parts[i]
    const room = Math.max(1, budget - out.length)
    const found: Array<{ at: number; part: number }> = []
    for (const term of terms) {
      let taken = 0
      for (let at = text.indexOf(term); at >= 0 && taken < room; at = text.indexOf(term, at + term.length)) {
        const part = partAt(starts, at)
        const end = part + 1 < starts.length ? starts[part + 1] - 1 : text.length
        if (at + term.length > end) continue
        found.push({ at, part })
        taken++
      }
    }
    found.sort((a, b) => a.at - b.at)
    const ordinals = new Map<number, number>()
    for (const { part } of found.slice(0, room)) {
      const ordinal = ordinals.get(part) ?? 0
      ordinals.set(part, ordinal + 1)
      out.push({ index: i, uuid, part: parts[part], ordinal })
    }
    if (found.length === 0 && parts.length > 0) out.push({ index: i, uuid, part: parts[0], ordinal: 0 })
  }
  return out
}

export interface TurnMatch {
  text: boolean
  thinking: boolean
  inputs: Set<string>
  results: Set<string>
}

function holds(text: string | undefined, terms: readonly string[], options: SearchOptions): boolean {
  return !!text && matchesAny(text, terms, options)
}

export function matchTurnParts(
  turn: ReplayTurn,
  query: string,
  options: SearchOptions = {},
): TurnMatch {
  const terms = searchTerms(query, options)
  const match: TurnMatch = { text: false, thinking: false, inputs: new Set(), results: new Set() }
  if (terms.length === 0) return match
  match.text = holds(turn.text, terms, options)
  match.thinking = holds(turn.thinking_text, terms, options)
  for (const call of turn.tool_calls ?? []) {
    if (holds(toolInputJson(call), terms, options)) match.inputs.add(call.id)
  }
  for (const r of turn.tool_results ?? []) {
    if (holds(toolResultShownText(r.content, r.is_error), terms, options)) match.results.add(r.tool_use_id)
  }
  return match
}
