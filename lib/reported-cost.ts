// When its process exits, Claude Code appends a `cost-state` line to the
// session's transcript: `totalCostUSD` (the session, its sub-agent and Workflow
// transcripts included), `modelUsage[model].costUSD`, `hasUnknownModelCost` and
// `startTime`. A `--resume` carries the line on: the next process keeps its
// `startTime` and adds to its cost. A process that dies writes none.

import type { ReportedCost } from '@/types/claude'
import type { TranscriptLine } from '@/lib/transcript-line'

export interface CostState {
  total: number
  byModel: Record<string, number>
  unknownModel: boolean
  startTime: number | null
}

const money = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0

/** Claude Code keys a model by the context it ran with (`claude-opus-5[1m]`); transcripts name it bare */
export function transcriptModelId(model: string): string {
  return model.replace(/\[[^\]]*\]$/, '')
}

export function readCostState(line: TranscriptLine): CostState | null {
  if (line?.type !== 'cost-state' || !money(line.totalCostUSD)) return null
  const byModel: Record<string, number> = {}
  for (const [model, usage] of Object.entries(line.modelUsage ?? {})) {
    const cost = usage?.costUSD
    if (!money(cost)) continue
    const id = transcriptModelId(model)
    byModel[id] = (byModel[id] ?? 0) + cost
  }
  return {
    total: line.totalCostUSD,
    byModel,
    unknownModel: line.hasUnknownModelCost === true,
    startTime: typeof line.startTime === 'number' && Number.isFinite(line.startTime) ? line.startTime : null,
  }
}

export function reportedCost(state: CostState | null, callsAfter: boolean, turnTimes: ArrayLike<number>): ReportedCost | null {
  if (!state || callsAfter || state.unknownModel) return null
  if (state.startTime !== null) {
    for (let i = 0; i < turnTimes.length; i++) if (turnTimes[i] < state.startTime) return null
  }
  return { total: state.total, by_model: state.byModel }
}
