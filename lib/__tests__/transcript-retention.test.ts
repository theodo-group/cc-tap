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
    expect(f.soonest.map(s => s.session_id)).toEqual(['b', 'a', 'c'])
    expect(f.soonest.map(s => s.expires_in_hours)).toEqual([-24, 5 * 24, 29 * 24])
  })

  it('carries what identifies a session: its title, branch, last use and prompt count', () => {
    const f = forecastRetention(
      [session('a', 25, { ai_title: 'Fix the login redirect', git_branch: 'fix/login', user_message_count: 12 }), session('b', 26)],
      undefined,
      NOW,
    )
    expect(f.soonest[0]).toMatchObject({ session_id: 'b', user_message_count: 0, last_activity: new Date(NOW - 26 * DAY).toISOString() })
    expect(f.soonest[0]).not.toHaveProperty('ai_title')
    expect(f.soonest[1]).toMatchObject({ ai_title: 'Fix the login redirect', git_branch: 'fix/login', user_message_count: 12 })
  })

  it('spreads the sessions still inside the period over one bucket a day', () => {
    const f = forecastRetention([session('a', 25), session('b', 31), session('c', 1), session('d', 25.5)], undefined, NOW)
    expect(f.timeline).toHaveLength(30)
    expect(f.timeline[4]).toEqual({ from_day: 4, to_day: 5, count: 1, this_week: 1 })
    expect(f.timeline[5]).toEqual({ from_day: 5, to_day: 6, count: 1, this_week: 1 })
    expect(f.timeline[29]).toEqual({ from_day: 29, to_day: 30, count: 1, this_week: 0 })
    expect(f.timeline.reduce((n, b) => n + b.count, 0)).toBe(f.session_count - f.overdue)
  })

  it('widens the buckets to end on the period, and counts apart the sessions due this week', () => {
    const f = forecastRetention([session('a', 0), session('b', 364), session('c', 355)], 365, NOW)
    expect(f.timeline).toHaveLength(30)
    expect(f.timeline[0]).toMatchObject({ from_day: 0, count: 2, this_week: 1 })
    expect(f.timeline[0].to_day).toBeCloseTo(365 / 30)
    expect(f.timeline[29]).toMatchObject({ to_day: 365, count: 1, this_week: 0 })
  })

  it('marks a session about to expire as due this week, not overdue', () => {
    const f = forecastRetention([session('a', 30 - 1 / 144), session('b', 30.5), session('c', 2)], undefined, NOW)
    expect(f.soonest.map(s => [s.session_id, s.due, s.expires_in_hours])).toEqual([
      ['b', 'overdue', -12],
      ['a', 'this_week', 1],
      ['c', 'later', 28 * 24],
    ])
    expect(f).toMatchObject({ overdue: 1, expiring_this_week: 1 })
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
