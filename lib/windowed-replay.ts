import type { CompactionEvent, ReplayData, ReplayTurn } from '@/types/claude'
import { inWindow, type TimeWindow } from '@/lib/time-window'

export function reindexCompactions(
  compactions: CompactionEvent[],
  allTurns: ReplayTurn[],
  keptTurns: ReplayTurn[],
): CompactionEvent[] {
  return compactions.map(c => {
    const anchor = allTurns[c.turn_index]
    const idx = anchor ? keptTurns.findIndex(t => t.uuid === anchor.uuid) : -1
    return { ...c, turn_index: idx >= 0 ? idx : keptTurns.length }
  })
}

export function windowReplay(replay: ReplayData, win: TimeWindow): ReplayData {
  const turns = replay.turns.filter(t => inWindow(t.timestamp, win))
  const compactions = reindexCompactions(
    replay.compactions.filter(c => inWindow(c.timestamp, win)),
    replay.turns,
    turns,
  )
  const total_cost = turns.reduce((s, t) => s + (t.estimated_cost ?? 0), 0)
  return { ...replay, turns, compactions, total_cost }
}
