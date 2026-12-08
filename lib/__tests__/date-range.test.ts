import { describe, it, expect } from 'vitest'
import { clickRangeDay } from '@/lib/date-range'

const day = (d: number) => new Date(2026, 9, d)

describe('clickRangeDay', () => {
  it('starts a new range on the first click', () => {
    expect(clickRangeDay(null, day(10))).toEqual({ kind: 'start', start: day(10) })
  })

  it('completes the range on the second click', () => {
    expect(clickRangeDay(day(10), day(14))).toEqual({ kind: 'complete', range: { from: day(10), to: day(14) } })
  })

  it('orders the ends when the second click is earlier', () => {
    expect(clickRangeDay(day(14), day(10))).toEqual({ kind: 'complete', range: { from: day(10), to: day(14) } })
  })

  it('makes a one-day range when the same day is clicked twice', () => {
    expect(clickRangeDay(day(10), day(10))).toEqual({ kind: 'complete', range: { from: day(10), to: day(10) } })
  })
})
