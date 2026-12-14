import { describe, it, expect } from 'vitest'
import { formatAxisValue, niceScale, niceStep, scaleWithIntervals, outlierCeiling, spacedPeaks } from '@/lib/chart-scale'

function labels(dataMax: number, opts?: { prefix?: string }) {
  const { ticks, step } = niceScale(dataMax)
  return ticks.map(t => formatAxisValue(t, step, opts))
}

describe('niceStep', () => {
  it('rounds up to 1, 2, 2.5 or 5 times a power of ten', () => {
    expect(niceStep(0.7)).toBe(1)
    expect(niceStep(900)).toBe(1000)
    expect(niceStep(1100)).toBe(2000)
    expect(niceStep(2200)).toBe(2500)
    expect(niceStep(3300)).toBe(5000)
    expect(niceStep(0.03)).toBe(0.05)
  })

  it('falls back to 1 for zero, negative or non-finite input', () => {
    expect(niceStep(0)).toBe(1)
    expect(niceStep(-5)).toBe(1)
    expect(niceStep(Number.NaN)).toBe(1)
  })
})

describe('niceScale', () => {
  it('covers the data maximum with evenly spaced ticks from zero', () => {
    for (const dataMax of [1, 7, 55, 220, 900, 3_600, 4_120, 1_416.03, 98_765, 3_400_000_000]) {
      const { ticks, max, step } = niceScale(dataMax)
      expect(ticks[0]).toBe(0)
      expect(max).toBeGreaterThanOrEqual(dataMax)
      expect(max - step).toBeLessThan(dataMax)
      ticks.slice(1).forEach((t, i) => expect(t - ticks[i]).toBeCloseTo(step))
    }
  })

  it('keeps the tick count close to the target', () => {
    for (const dataMax of [3, 42, 999, 12_345, 7_654_321]) {
      const n = niceScale(dataMax).ticks.length
      expect(n).toBeGreaterThanOrEqual(3)
      expect(n).toBeLessThanOrEqual(7)
    }
  })

  it('returns a usable 0-1 axis when there is no data', () => {
    expect(niceScale(0)).toEqual({ ticks: [0, 1], max: 1, step: 1 })
    expect(niceScale(Number.NaN).max).toBe(1)
  })
})

describe('formatAxisValue', () => {
  it('gives every tick a distinct label that matches its value', () => {
    expect(labels(3_600)).toEqual(['0', '1k', '2k', '3k', '4k'])
    expect(labels(220)).toEqual(['0', '100', '200', '300'])
    expect(labels(1_416.03, { prefix: '$' })).toEqual(['$0', '$500', '$1k', '$1.5k'])
    expect(labels(900)).toEqual(['0', '250', '500', '750', '1k'])
  })

  it('shows the decimals a quarter step needs instead of rounding them away', () => {
    expect(formatAxisValue(1_250, 250)).toBe('1.25k')
    expect(formatAxisValue(0.15, 0.05)).toBe('0.15')
  })

  it('scales token counts to M and B', () => {
    expect(formatAxisValue(3_500_000_000, 500_000_000)).toBe('3.5B')
    expect(formatAxisValue(2_500_000, 500_000)).toBe('2.5M')
  })

  it('never repeats a label on any generated axis', () => {
    for (let dataMax = 1; dataMax < 5_000_000; dataMax = Math.ceil(dataMax * 1.37)) {
      const l = labels(dataMax)
      expect(new Set(l).size).toBe(l.length)
    }
  })

  it('keeps the sign of negative values', () => {
    expect(formatAxisValue(-1_500, 500, { prefix: '$' })).toBe('-$1.5k')
  })
})

describe('scaleWithIntervals', () => {
  it('covers the data with exactly the intervals asked for', () => {
    expect(scaleWithIntervals(37, 3).ticks).toEqual([0, 20, 40, 60])
    expect(scaleWithIntervals(5800, 3).ticks).toEqual([0, 2000, 4000, 6000])
    expect(scaleWithIntervals(7, 4).ticks).toEqual([0, 2, 4, 6, 8])
  })

  it('keeps whole steps for counts and survives no data', () => {
    expect(scaleWithIntervals(2, 3, { wholeSteps: true }).ticks).toEqual([0, 1, 2, 3])
    expect(scaleWithIntervals(0, 3, { wholeSteps: true }).ticks).toEqual([0, 1, 2, 3])
    expect(scaleWithIntervals(2, 4).ticks).toEqual([0, 0.5, 1, 1.5, 2])
  })
})

describe('outlierCeiling', () => {
  it('stops the axis at a typical high day when a few days dwarf the rest', () => {
    const days = [...Array.from({ length: 38 }, (_, i) => 10 + i), 300, 1400]
    expect(outlierCeiling(days)).toBe(47)
  })

  it('keeps a day that is only a little above the typical high on the axis', () => {
    const days = [...Array.from({ length: 38 }, (_, i) => 10 + i), 60, 1400]
    expect(outlierCeiling(days)).toBe(60)
  })

  it('leaves the axis alone when the highest day is not far above the rest', () => {
    expect(outlierCeiling(Array.from({ length: 40 }, (_, i) => 10 + i))).toBeNull()
  })

  it('ignores empty days and does not judge a handful of values', () => {
    expect(outlierCeiling([0, 0, 0, 5, 900])).toBeNull()
    expect(outlierCeiling([])).toBeNull()
  })
})

describe('spacedPeaks', () => {
  it('keeps the highest of neighbouring peaks and every peak that stands apart', () => {
    expect(spacedPeaks([5, 90, 120, 80, 5, 5, 5, 70, 5], 50, 3)).toEqual([2, 7])
  })

  it('keeps peaks that are exactly the gap apart', () => {
    expect(spacedPeaks([90, 5, 5, 80], 50, 3)).toEqual([0, 3])
  })

  it('returns nothing when no value is above the ceiling', () => {
    expect(spacedPeaks([1, 2, 3], 50, 3)).toEqual([])
  })
})
