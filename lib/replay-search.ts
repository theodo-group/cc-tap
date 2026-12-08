import type { ReplayTurn } from '@/types/claude'
import { findTerm, fold, foldText, inputText, matchesAny, searchTerms, type SearchOptions } from '@/lib/search-query'

export type { SearchOptions } from '@/lib/search-query'

export interface ReplayHit {
  index: number
  uuid: string
}

export function turnSearchText(
  turn: ReplayTurn,
  toolResults?: Map<string, { content: string; is_error: boolean }>,
): string {
  const parts: string[] = [turn.text ?? '']
  if (turn.thinking_text) parts.push(turn.thinking_text)
  for (const c of turn.tool_calls ?? []) {
    parts.push(c.name)
    parts.push(inputText(c.input))
    const res = toolResults?.get(c.id)
    if (res) parts.push(res.content)
  }
  for (const r of turn.tool_results ?? []) parts.push(r.content)
  return parts.filter(Boolean).join('\n')
}

export interface ReplayIndex {
  uuids: readonly string[]
  lowered: readonly string[]
  cased?: readonly string[]
  refold: () => string[]
  previousSearch?: PreviousSearch
}

export function buildReplayIndex(
  turns: readonly ReplayTurn[],
  toolResults?: Map<string, { content: string; is_error: boolean }>,
): ReplayIndex {
  const refold = () => turns.map(t => fold(turnSearchText(t, toolResults)))
  return {
    uuids: turns.map(t => t.uuid),
    lowered: turns.map(t => foldText(turnSearchText(t, toolResults))),
    refold,
  }
}

function ensureCasedTexts(index: ReplayIndex): readonly string[] {
  return (index.cased ??= index.refold())
}

function releaseCasedTexts(index: ReplayIndex): void {
  index.cased = undefined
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

  if (!caseSensitive) releaseCasedTexts(index)
  const texts = caseSensitive ? ensureCasedTexts(index) : index.lowered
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
  toolResults?: Map<string, { content: string; is_error: boolean }>,
  options: SearchOptions = {},
): TurnMatch {
  const terms = searchTerms(query, options)
  const match: TurnMatch = { text: false, thinking: false, inputs: new Set(), results: new Set() }
  if (terms.length === 0) return match
  match.text = holds(turn.text, terms, options)
  match.thinking = holds(turn.thinking_text, terms, options)
  for (const call of turn.tool_calls ?? []) {
    if (holds(`${call.name}\n${inputText(call.input)}`, terms, options)) match.inputs.add(call.id)
    const res = toolResults?.get(call.id)
    if (res && holds(res.content, terms, options)) match.results.add(call.id)
  }
  for (const r of turn.tool_results ?? []) {
    if (holds(r.content, terms, options)) match.results.add(r.tool_use_id)
  }
  return match
}
