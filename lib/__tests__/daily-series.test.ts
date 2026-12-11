import { describe, expect, it } from 'vitest'
import { fillDailyGaps, formatDayLabel } from '@/lib/daily-series'

const empty = (date: string) => ({ date, total: 0 })

describe('fillDailyGaps', () => {
  it('adds a zero day for every calendar day missing between the first and last', () => {
    const rows = [{ date: '2026-09-19', total: 5 }, { date: '2026-09-22', total: 2 }]
    expect(fillDailyGaps(rows, empty)).toEqual([
      { date: '2026-09-19', total: 5 },
      { date: '2026-09-20', total: 0 },
      { date: '2026-09-21', total: 0 },
      { date: '2026-09-22', total: 2 },
    ])
  })

  it('sorts unsorted input and keeps each day once', () => {
    const rows = [{ date: '2026-03-02', total: 1 }, { date: '2026-02-28', total: 3 }]
    expect(fillDailyGaps(rows, empty).map(r => r.date)).toEqual(['2026-02-28', '2026-03-01', '2026-03-02'])
  })

  it('crosses a daylight-saving change without skipping or repeating a day', () => {
    const rows = [{ date: '2026-10-24', total: 1 }, { date: '2026-10-27', total: 1 }]
    expect(fillDailyGaps(rows, empty)).toHaveLength(4)
  })

  it('returns nothing for no rows', () => {
    expect(fillDailyGaps([], empty)).toEqual([])
  })
})

describe('formatDayLabel', () => {
  it('names the month instead of numbering it', () => {
    expect(formatDayLabel('2026-12-08')).toBe('Dec 8')
  })
})
