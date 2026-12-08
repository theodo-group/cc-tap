import { RANKS, type RankId } from '@/lib/wrapped'

const CUT_MS = 620
const CUTS = 4
const DARK_MS = 1900
const STALL_MS = 1900
const AFTER_IMPACT_MS = 8000

export const RANK_HOLD_MS = 1500

export interface RankOpening {
  montageAt: number
  cutsAt: number[]
  darkAt: number
  gateAt: number
}

export function rankOpening(startAt: number): RankOpening {
  const darkAt = startAt + CUTS * CUT_MS
  return {
    montageAt: startAt,
    cutsAt: Array.from({ length: CUTS }, (_, i) => startAt + i * CUT_MS),
    darkAt,
    gateAt: darkAt + DARK_MS,
  }
}

export function rankClimbSteps(rank: RankId): number {
  return Math.max(1, RANKS.indexOf(rank))
}

const climbGap = (i: number) => Math.min(1100, 360 * 1.25 ** i)

export interface RankClimb {
  stepsAt: number[]
  stallAt: number
  impactAt: number
}

export function rankClimb(rank: RankId): RankClimb {
  const stepsAt = [0]
  for (let i = 1; i < rankClimbSteps(rank); i++) stepsAt.push(stepsAt[i - 1] + climbGap(i - 1))
  const stallAt = stepsAt[stepsAt.length - 1] + climbGap(stepsAt.length - 1)
  return { stepsAt, stallAt, impactAt: stallAt + STALL_MS }
}

export function rankSlideMs(rank: RankId, startAt: number): number {
  return rankOpening(startAt).gateAt + rankClimb(rank).impactAt + AFTER_IMPACT_MS
}
