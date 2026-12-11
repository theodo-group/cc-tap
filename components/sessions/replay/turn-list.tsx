'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useVirtualizer, useWindowVirtualizer, type Virtualizer } from '@tanstack/react-virtual'
import { UserTurnCard, AssistantTurnCard } from './turn-cards'
import { CompactionCard } from './compaction-card'
import { inWindow, type TimeWindow } from '@/lib/time-window'
import type { CompactionEvent, ReplayTurn } from '@/types/claude'
import type { TurnMatch } from '@/lib/replay-search'
import { Undo2 } from 'lucide-react'

const ESTIMATED_TURN_HEIGHT = 160
const OVERSCAN = 6

/** Measure a card on the next frame, and let React batch the re-render: the
 *  virtualiser otherwise flushes it synchronously, which React refuses from
 *  inside a lifecycle and logs on every jump. */
const SHARED_OPTIONS = {
  useAnimationFrameWithResizeObserver: true,
  useFlushSync: false,
}

interface TurnListProps {
  turns: readonly ReplayTurn[]
  toolResults: Map<string, { content: string; is_error: boolean }>
  compactions: readonly CompactionEvent[]
  window?: TimeWindow | null
  hitUuids?: ReadonlySet<string>
  current?: { uuid: string; match: TurnMatch }
  focus?: { index: number; nonce: number } | null
  onRenderedChange?: (first: number, last: number) => void
}

export function TurnList(props: TurnListProps) {
  const [listTop, setListTop] = useState(0)
  const [element, setElement] = useState<HTMLDivElement | null>(null)
  const takeList = useCallback((el: HTMLDivElement | null) => {
    setElement(el)
    if (el) setListTop(el.offsetTop)
  }, [])
  useEffect(() => {
    if (!element) return
    const measure = () => setListTop(element.offsetTop)
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [element])

  const virtualizer = useWindowVirtualizer({
    count: props.turns.length,
    estimateSize: () => ESTIMATED_TURN_HEIGHT,
    overscan: OVERSCAN,
    scrollMargin: listTop,
    getItemKey: i => props.turns[i].uuid || i,
    ...SHARED_OPTIONS,
  })

  return <Rows {...props} virtualizer={virtualizer} offset={listTop} takeList={takeList} />
}

export function PanelTurnList({ scroller, ...props }: TurnListProps & { scroller: HTMLElement | null }) {
  const virtualizer = useVirtualizer({
    count: props.turns.length,
    getScrollElement: () => scroller,
    estimateSize: () => ESTIMATED_TURN_HEIGHT,
    overscan: OVERSCAN,
    getItemKey: i => props.turns[i].uuid || i,
    ...SHARED_OPTIONS,
  })

  return <Rows {...props} virtualizer={virtualizer} offset={0} />
}

function adjustScrollForItemsAbove<TScrollElement extends Element | Window>(virtualizer: Virtualizer<TScrollElement, Element>) {
  // The virtualiser reads this off the instance; it takes no such option.
  virtualizer.shouldAdjustScrollPositionOnItemSizeChange = (item, _delta, instance) =>
    item.start + item.size <= (instance.scrollOffset ?? 0)
}

interface RowsProps<TScrollElement extends Element | Window> extends TurnListProps {
  virtualizer: Virtualizer<TScrollElement, Element>
  offset: number
  takeList?: (el: HTMLDivElement | null) => void
}

function Rows<TScrollElement extends Element | Window>({
  turns, toolResults, compactions, window: win, hitUuids, current, focus, onRenderedChange,
  virtualizer, offset, takeList,
}: RowsProps<TScrollElement>) {
  // Keep the scroll where the reader put it when a card above the fold is
  // measured. The virtualiser skips that correction while the reader scrolls
  // up, which is exactly when it is needed: the cards coming into view above
  // have never been measured, and every correction moves the text under the eye.
  useEffect(() => adjustScrollForItemsAbove(virtualizer), [virtualizer])

  const compactionByIndex = useMemo(() => new Map(compactions.map(c => [c.turn_index, c])), [compactions])
  const trailingCompactions = useMemo(() => compactions.filter(c => c.turn_index >= turns.length), [compactions, turns.length])
  const assistantNumbers = useMemo(() => {
    const numbers = new Array<number>(turns.length)
    let n = 0
    for (let i = 0; i < turns.length; i++) numbers[i] = turns[i].type === 'assistant' ? ++n : 0
    return numbers
  }, [turns])

  const nonce = focus?.nonce
  const index = focus?.index
  useEffect(() => {
    if (index === undefined || index < 0) return
    virtualizer.scrollToIndex(index, { align: 'center' })
  }, [nonce, index, virtualizer])

  const items = virtualizer.getVirtualItems()
  const first = items[0]?.index ?? 0
  const last = items[items.length - 1]?.index ?? 0
  useEffect(() => { onRenderedChange?.(first, last) }, [first, last, onRenderedChange])

  return (
    <>
      <div ref={takeList} className="relative" style={{ height: virtualizer.getTotalSize() }}>
        {items.map(item => {
          const i = item.index
          const turn = turns[i]
          const startsDiscarded = turn.discarded && !turns[i - 1]?.discarded
          const isHit = hitUuids?.has(turn.uuid) ?? false
          const isCurrent = turn.uuid === current?.uuid
          const wrapClass = [
            turn.discarded && 'opacity-50 saturate-50',
            !inWindow(turn.timestamp, win ?? null) && 'opacity-40',
            isHit && 'rounded-xl ring-1 ring-primary/40',
            isHit && isCurrent && 'ring-2 ring-primary',
          ].filter(Boolean).join(' ') || undefined

          return (
            <div
              key={item.key}
              data-index={i}
              ref={virtualizer.measureElement}
              className="absolute inset-x-0 top-0"
              style={{ transform: `translateY(${item.start - offset}px)` }}
            >
              <div data-turn={turn.uuid} className={wrapClass}>
                {startsDiscarded && (
                  <div className="my-3 flex items-center gap-2 rounded-md border border-tap-series-4/40 bg-tap-series-4/10 px-4 py-2 text-sm text-tap-series-4">
                    <Undo2 className="h-4 w-4" />
                    <span className="font-semibold">REWIND</span>
                    <span className="text-tap-series-4/80">the turns below were discarded. Their tokens still count.</span>
                  </div>
                )}
                {turn.type === 'user' ? (
                  <UserTurnCard
                    turn={turn}
                    turnNumber={i + 1}
                    compactionBefore={compactionByIndex.get(i)}
                    toolResults={toolResults}
                    match={isCurrent ? current?.match : undefined}
                  />
                ) : (
                  <AssistantTurnCard
                    turn={turn}
                    turnNumber={assistantNumbers[i]}
                    compactionBefore={compactionByIndex.get(i)}
                    toolResults={toolResults}
                    match={isCurrent ? current?.match : undefined}
                  />
                )}
              </div>
            </div>
          )
        })}
      </div>
      {trailingCompactions.map(c => <CompactionCard key={c.uuid} event={c} />)}
    </>
  )
}
