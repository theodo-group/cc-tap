import { describe, it, expect } from 'vitest'
import { reindexCompactions, windowReplay } from '@/lib/windowed-replay'
import type { CompactionEvent, ReplayData, ReplayTurn } from '@/types/claude'

const T0 = Date.UTC(2026, 8, 17, 8, 0, 0)
const MIN = 60_000

function turn(uuid: string, minute: number, cost = 0): ReplayTurn {
  return { uuid, parentUuid: null, type: 'assistant', timestamp: new Date(T0 + minute * MIN).toISOString(), estimated_cost: cost }
}

function compaction(uuid: string, minute: number, turnIndex: number): CompactionEvent {
  return { uuid, timestamp: new Date(T0 + minute * MIN).toISOString(), trigger: 'auto', pre_tokens: 0, turn_index: turnIndex }
}

const turns = [turn('a', 0, 1), turn('b', 10, 2), turn('c', 20, 4), turn('d', 30, 8)]

describe('reindexCompactions', () => {
  it('points each compaction at the same turn in the kept list', () => {
    const kept = [turns[1], turns[2], turns[3]]
    expect(reindexCompactions([compaction('x', 15, 2)], turns, kept)[0].turn_index).toBe(1)
  })

  it('moves a compaction to the end when its turn was dropped or never existed', () => {
    const kept = [turns[0], turns[1]]
    expect(reindexCompactions([compaction('x', 25, 3)], turns, kept)[0].turn_index).toBe(2)
    expect(reindexCompactions([compaction('y', 35, 4)], turns, kept)[0].turn_index).toBe(2)
  })
})

describe('windowReplay', () => {
  const replay: ReplayData = {
    session_id: 's',
    turns,
    compactions: [compaction('early', 5, 1), compaction('mid', 15, 2)],
    summaries: [],
    total_cost: 15,
  }

  it('keeps turns and compactions inside the window and re-prices the window', () => {
    const view = windowReplay(replay, { from: T0 + 10 * MIN, to: T0 + 20 * MIN })
    expect(view.turns.map(t => t.uuid)).toEqual(['b', 'c'])
    expect(view.compactions).toEqual([{ ...replay.compactions[1], turn_index: 1 }])
    expect(view.total_cost).toBe(6)
  })
})
