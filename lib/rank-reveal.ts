import { RANKS, type RankId } from '@/lib/wrapped'

// The timing of the rank reveal, in story time. The slide plays this schedule
// and the player sizes the slide from it, so the two cannot disagree.

const CUT_MS = 620
const CUTS = 4
const DARK_MS = 1900
const STALL_MS = 1900
/** Time left on screen once the rank has landed */
const AFTER_IMPACT_MS = 8000

/** How long the button has to be held to open the gate */
export const RANK_HOLD_MS = 1500

export interface RankOpening {
  montageAt: number
  /** When each hard cut of the montage appears; the first comes with the montage */
  cutsAt: number[]
  darkAt: number
  /** When the story stops and waits for the viewer to hold the button */
  gateAt: number
}

/** Everything up to the gate, counted from the slide's start. */
export function rankOpening(startAt: number): RankOpening {
  const darkAt = startAt + CUTS * CUT_MS
  return {
    montageAt: startAt,
    cutsAt: Array.from({ length: CUTS }, (_, i) => startAt + i * CUT_MS),
    darkAt,
    gateAt: darkAt + DARK_MS,
  }
}

/** How many letters the climb shows before the real one lands: every rank below it. */
export function rankClimbSteps(rank: RankId): number {
  return Math.max(1, RANKS.indexOf(rank))
}

/** Each step up takes a little longer than the one before. */
const climbGap = (i: number) => Math.min(1100, 360 * 1.25 ** i)

export interface RankClimb {
  /** When each letter appears; the first is on screen as the gate opens */
  stepsAt: number[]
  /** When the climb hangs, one rank short of the answer */
  stallAt: number
  impactAt: number
}

/** The climb, counted from the moment the gate opens. */
export function rankClimb(rank: RankId): RankClimb {
  const stepsAt = [0]
  for (let i = 1; i < rankClimbSteps(rank); i++) stepsAt.push(stepsAt[i - 1] + climbGap(i - 1))
  const stallAt = stepsAt[stepsAt.length - 1] + climbGap(stepsAt.length - 1)
  return { stepsAt, stallAt, impactAt: stallAt + STALL_MS }
}

/** How long the slide stays up, not counting the wait at the gate. */
export function rankSlideMs(rank: RankId, startAt: number): number {
  return rankOpening(startAt).gateAt + rankClimb(rank).impactAt + AFTER_IMPACT_MS
}
