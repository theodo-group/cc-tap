import type { UsageTurn } from '@/lib/claude-reader'
import type { UsagePlan } from '@/lib/config'

export const FIVE_HOURS_MS = 5 * 60 * 60 * 1000
export const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000

export interface WindowStat {
  costUSD: number
  totalTokens: number
  turnCount: number
  startMs: number | null
  resetMs: number | null
  capUSD: number
  fraction: number
}

export interface PaceStat {
  usdPerMin: number
  projectedAtResetUSD: number
  capHitMs: number | null
}

export interface PlanPreset {
  id: UsagePlan
  label: string
  cap5hUSD: number
  cap7dUSD: number
}

export const ESTIMATED_PLAN_CAPS: Record<Exclude<UsagePlan, 'custom'>, PlanPreset> = {
  pro:    { id: 'pro',    label: 'Pro',     cap5hUSD: 70,   cap7dUSD: 1500 },
  max5x:  { id: 'max5x',  label: 'Max 5×',  cap5hUSD: 350,  cap7dUSD: 7500 },
  max20x: { id: 'max20x', label: 'Max 20×', cap5hUSD: 1400, cap7dUSD: 30000 },
}

const MAX_TIER_WHEN_UNKNOWN = 'max5x'

export function planFromOrgType(orgType?: string): Exclude<UsagePlan, 'custom'> {
  if (!orgType) return 'pro'
  const t = orgType.toLowerCase()
  if (t.includes('max')) return MAX_TIER_WHEN_UNKNOWN
  return 'pro'
}

function fraction(cost: number, cap: number): number {
  if (cap <= 0) return 0
  return cost / cap
}

export function computeFiveHourBlock(turns: UsageTurn[], nowMs: number, capUSD: number): WindowStat {
  let blockStart: number | null = null
  for (const t of turns) {
    if (blockStart === null || t.ts - blockStart >= FIVE_HOURS_MS) {
      blockStart = t.ts
    }
  }

  const empty: WindowStat = {
    costUSD: 0, totalTokens: 0, turnCount: 0,
    startMs: null, resetMs: null, capUSD, fraction: 0,
  }
  if (blockStart === null) return empty

  const resetMs = blockStart + FIVE_HOURS_MS
  if (nowMs >= resetMs) return empty

  let costUSD = 0, totalTokens = 0, turnCount = 0
  for (const t of turns) {
    if (t.ts < blockStart) continue
    costUSD += t.costUSD
    totalTokens += t.inputTokens + t.outputTokens + t.cacheReadTokens + t.cacheWriteTokens
    turnCount++
  }
  return { costUSD, totalTokens, turnCount, startMs: blockStart, resetMs, capUSD, fraction: fraction(costUSD, capUSD) }
}

function nextWeeklyReset(anchorMs: number, nowMs: number): number {
  const periods = Math.ceil((nowMs - anchorMs) / SEVEN_DAYS_MS)
  const resetMs = anchorMs + Math.max(periods, 0) * SEVEN_DAYS_MS
  return resetMs <= nowMs ? resetMs + SEVEN_DAYS_MS : resetMs
}

export function computeWeeklyWindow(
  turns: UsageTurn[],
  nowMs: number,
  capUSD: number,
  weeklyResetIso?: string,
): WindowStat {
  let periodStart: number
  let resetMs: number | null

  const anchor = weeklyResetIso ? Date.parse(weeklyResetIso) : NaN
  if (!isNaN(anchor)) {
    resetMs = nextWeeklyReset(anchor, nowMs)
    periodStart = resetMs - SEVEN_DAYS_MS
  } else {
    periodStart = nowMs - SEVEN_DAYS_MS
    resetMs = null
  }

  let costUSD = 0, totalTokens = 0, turnCount = 0
  for (const t of turns) {
    if (t.ts < periodStart) continue
    costUSD += t.costUSD
    totalTokens += t.inputTokens + t.outputTokens + t.cacheReadTokens + t.cacheWriteTokens
    turnCount++
  }
  return { costUSD, totalTokens, turnCount, startMs: periodStart, resetMs, capUSD, fraction: fraction(costUSD, capUSD) }
}

export function computePace(block: WindowStat, nowMs: number): PaceStat {
  const none: PaceStat = { usdPerMin: 0, projectedAtResetUSD: block.costUSD, capHitMs: null }
  if (block.startMs === null || block.resetMs === null) return none

  const elapsedMin = Math.max((nowMs - block.startMs) / 60_000, 0.5)
  const usdPerMin = block.costUSD / elapsedMin
  const remainingMin = (block.resetMs - nowMs) / 60_000
  const projectedAtResetUSD = block.costUSD + usdPerMin * Math.max(remainingMin, 0)

  let capHitMs: number | null = null
  if (usdPerMin > 0 && block.costUSD < block.capUSD) {
    const minsToCap = (block.capUSD - block.costUSD) / usdPerMin
    const hit = nowMs + minsToCap * 60_000
    if (hit < block.resetMs) capHitMs = hit
  }
  return { usdPerMin, projectedAtResetUSD, capHitMs }
}

export function calibrateCap(consumedUSD: number, percentShown: number): number | null {
  if (percentShown <= 0 || consumedUSD <= 0) return null
  return consumedUSD / (percentShown / 100)
}
