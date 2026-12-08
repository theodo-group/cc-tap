import { describe, expect, it } from 'vitest'
import { RANKS } from '@/lib/wrapped'
import { rankClimb, rankClimbSteps, rankOpening, rankSlideMs } from '@/lib/rank-reveal'

describe('rank opening', () => {
  it('runs four cuts, then the dark, then the gate', () => {
    expect(rankOpening(2250)).toEqual({
      montageAt: 2250,
      cutsAt: [2250, 2870, 3490, 4110],
      darkAt: 4730,
      gateAt: 6630,
    })
  })
})

describe('rank climb', () => {
  it('shows every rank below the viewer\'s own, and at least one', () => {
    expect(rankClimbSteps('F')).toBe(1)
    expect(rankClimbSteps('E')).toBe(1)
    expect(rankClimbSteps('D')).toBe(2)
    expect(rankClimbSteps('G')).toBe(9)
  })

  it('never shows the viewer\'s own rank or anything above it', () => {
    for (const rank of RANKS) {
      const shown = RANKS.slice(0, rankClimb(rank).stepsAt.length)
      if (rank !== 'F') expect(shown).not.toContain(rank)
      expect(shown.length).toBeLessThanOrEqual(Math.max(1, RANKS.indexOf(rank)))
    }
  })

  it('stalls after one letter for the lowest grade', () => {
    expect(rankClimb('E')).toEqual({ stepsAt: [0], stallAt: 360, impactAt: 2260 })
  })

  it('slows down at every step, up to a ceiling', () => {
    const { stepsAt, stallAt } = rankClimb('G')
    const times = [...stepsAt, stallAt]
    const gaps = times.slice(1).map((t, i) => t - times[i])
    expect(gaps[0]).toBe(360)
    for (let i = 1; i < gaps.length; i++) expect(gaps[i]).toBeGreaterThanOrEqual(gaps[i - 1])
    expect(Math.max(...gaps)).toBe(1100)
  })

  it('lands a fixed stall after the climb hangs', () => {
    for (const rank of RANKS) {
      const climb = rankClimb(rank)
      expect(climb.impactAt - climb.stallAt).toBe(1900)
    }
  })
})

describe('rank slide length', () => {
  it('covers the opening, the climb and eight seconds on the landed rank', () => {
    expect(rankSlideMs('E', 2250)).toBe(6630 + 2260 + 8000)
  })

  it('grows with the rank, since a higher rank has more letters to climb', () => {
    const lengths = RANKS.slice(1).map(rank => rankSlideMs(rank, 2250))
    for (let i = 1; i < lengths.length; i++) expect(lengths[i]).toBeGreaterThan(lengths[i - 1])
  })
})
