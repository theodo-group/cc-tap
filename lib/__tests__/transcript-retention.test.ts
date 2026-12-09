import { describe, expect, it } from 'vitest'
import { DEFAULT_CLEANUP_PERIOD_DAYS, forecastRetention, type RetentionInput } from '@/lib/transcript-retention'

const NOW = Date.parse('2026-06-30T12:00:00.000Z')
const DAY = 86_400_000

function session(id: string, daysAgo: number, extra: Partial<RetentionInput> = {}): RetentionInput {
  return {
    session_id: id,
    project_path: '/p',
    first_prompt: id,
    start_time: new Date(NOW - daysAgo * DAY - DAY).toISOString(),
    last_activity: new Date(NOW - daysAgo * DAY).toISOString(),
    ...extra,
  }
}

describe('forecastRetention', () => {
  it('uses the 30-day default when cleanupPeriodDays is unset', () => {
    const f = forecastRetention([session('a', 25), session('b', 31), session('c', 1)], undefined, NOW)
    expect(f).toMatchObject({
      period_days: DEFAULT_CLEANUP_PERIOD_DAYS,
      is_default: true,
      session_count: 3,
      overdue: 1,
      expiring_this_week: 1,
      oldest_activity: new Date(NOW - 31 * DAY).toISOString(),
    })
    expect(f.soonest.map(s => s.session_id)).toEqual(['a', 'c'])
    expect(f.soonest[0].expires_in_hours).toBe(5 * 24)
  })

  it('counts from last activity, falling back to the start time', () => {
    const f = forecastRetention(
      [session('a', 10, { last_activity: undefined, start_time: new Date(NOW - 9 * DAY).toISOString() })],
      10,
      NOW,
    )
    expect(f).toMatchObject({ period_days: 10, is_default: false, overdue: 0, expiring_this_week: 1 })
  })

  it('flags a value Claude Code rejects and forecasts with the default', () => {
    const f = forecastRetention([session('a', 5)], 0, NOW)
    expect(f).toMatchObject({ period_days: 30, is_default: false, invalid_value: 0 })
  })

  it('skips sessions without a usable date', () => {
    const f = forecastRetention([session('a', 1, { last_activity: 'nope', start_time: 'nope' })], undefined, NOW)
    expect(f).toMatchObject({ session_count: 0, soonest: [] })
    expect(f.oldest_activity).toBeUndefined()
  })
})
