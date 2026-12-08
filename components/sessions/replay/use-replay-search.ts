'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  buildReplayIndex, matchTurnParts, searchIndex,
  type ReplayHit, type TurnMatch,
} from '@/lib/replay-search'
import { searchTerms, type SearchOptions } from '@/lib/search-query'
import {
  clearHighlights, paintHighlights, scrollRangeIntoView, termRanges,
  type HighlightNames,
} from '@/lib/replay-highlight'
import { turnSelector } from '@/lib/turn-at-time'
import type { ReplayTurn } from '@/types/claude'

const PAINT_DELAY_MS = 60
const HIT_MOUNT_TIMEOUT_MS = 2000
const SETTLE_SCROLLS = 6
const SETTLE_DELAY_MS = 80

const isOnScreen = (box: DOMRect) => box.top >= 0 && box.bottom <= window.innerHeight

function scrollHitIntoViewWhileListSettles(
  findTurn: () => HTMLElement | null,
  markIn: (turn: HTMLElement) => Range | undefined,
): () => void {
  let frame = 0
  let timer: ReturnType<typeof setTimeout> | undefined
  let scrolls = 0
  const mountDeadline = performance.now() + HIT_MOUNT_TIMEOUT_MS
  const nextFrame = () => { frame = requestAnimationFrame(attempt) }
  const attempt = () => {
    const turn = findTurn()
    if (!turn) { if (performance.now() < mountDeadline) nextFrame(); return }
    const mark = markIn(turn)
    if (isOnScreen((mark ?? turn).getBoundingClientRect())) return
    if (mark) scrollRangeIntoView(mark)
    else turn.scrollIntoView({ block: 'center' })
    if (++scrolls < SETTLE_SCROLLS) timer = setTimeout(nextFrame, SETTLE_DELAY_MS)
  }
  nextFrame()
  return () => { cancelAnimationFrame(frame); clearTimeout(timer) }
}

export interface ReplaySearchOptions {
  names: HighlightNames
  root: HTMLElement | null
  enabled?: boolean
}

export interface ReplaySearchState {
  open: boolean
  onOpenChange: (open: boolean) => void
  query: string
  onQueryChange: (query: string) => void
  exact: boolean
  onExactChange: (on: boolean) => void
  caseSensitive: boolean
  onCaseSensitiveChange: (on: boolean) => void
  hits: ReplayHit[]
  position: number
  onStep: (delta: number) => void
  terms: string[]
  hitUuids: ReadonlySet<string>
  current?: { uuid: string; index: number; match: TurnMatch }
  onRenderedChange: (first: number, last: number) => void
}

export function useReplaySearch(
  turns: readonly ReplayTurn[] | undefined,
  toolResults: Map<string, { content: string; is_error: boolean }>,
  { names, root, enabled = true }: ReplaySearchOptions,
): ReplaySearchState {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [position, setPosition] = useState(0)
  const [caseSensitive, setCaseSensitive] = useState(false)
  const [exact, setExact] = useState(true)
  const [rendered, setRendered] = useState<[number, number]>([0, 0])

  const options: SearchOptions = useMemo(() => ({ caseSensitive, exact }), [caseSensitive, exact])
  const index = useMemo(() => (turns ? buildReplayIndex(turns, toolResults) : null), [turns, toolResults])

  const live = open && enabled ? query : ''
  const hits = useMemo(() => (index ? searchIndex(index, live, options) : []), [index, live, options])
  const terms = useMemo(() => searchTerms(live, options), [live, options])
  const hitUuids = useMemo(() => new Set(hits.map(h => h.uuid)), [hits])

  const at = hits.length > 0 ? Math.min(position, hits.length - 1) : -1
  const hit = at >= 0 ? hits[at] : undefined
  const current = useMemo(() => {
    if (!hit || !turns) return undefined
    return { uuid: hit.uuid, index: hit.index, match: matchTurnParts(turns[hit.index], live, toolResults, options) }
  }, [hit, turns, live, toolResults, options])

  const onQueryChange = useCallback((q: string) => { setQuery(q); setPosition(0) }, [])
  const onCaseSensitiveChange = useCallback((on: boolean) => { setCaseSensitive(on); setPosition(0) }, [])
  const onExactChange = useCallback((on: boolean) => { setExact(on); setPosition(0) }, [])
  const onStep = useCallback((delta: number) => {
    setPosition(p => {
      const n = hits.length
      return n === 0 ? 0 : (((p + delta) % n) + n) % n
    })
  }, [hits.length])
  const onRenderedChange = useCallback((first: number, last: number) => setRendered([first, last]), [])

  const find = useCallback(
    (uuid: string) => root?.querySelector<HTMLElement>(turnSelector(uuid)) ?? null,
    [root],
  )

  useEffect(() => {
    if (!enabled) { clearHighlights(names); return }
    const t = setTimeout(
      () => paintHighlights(hits.map(h => h.uuid), hit?.uuid, terms, { caseSensitive, names, find }),
      PAINT_DELAY_MS,
    )
    return () => clearTimeout(t)
  }, [hits, hit, terms, caseSensitive, enabled, names, find, rendered])
  useEffect(() => () => clearHighlights(names), [names])

  const currentUuid = hit?.uuid
  useEffect(() => {
    if (!enabled || !currentUuid) return
    return scrollHitIntoViewWhileListSettles(
      () => find(currentUuid),
      turn => termRanges(turn, terms, 1, caseSensitive)[0],
    )
  }, [currentUuid, terms, caseSensitive, enabled, find])

  return {
    open, onOpenChange: setOpen,
    query, onQueryChange,
    exact, onExactChange,
    caseSensitive, onCaseSensitiveChange,
    hits, position: at, onStep,
    terms, hitUuids, current,
    onRenderedChange,
  }
}
