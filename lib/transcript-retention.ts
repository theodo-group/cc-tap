import type { RetentionForecast, RetentionSession } from '@/types/claude'

export const DEFAULT_CLEANUP_PERIOD_DAYS = 30
const DAY_MS = 86_400_000
const SOONEST_LIMIT = 5

export interface RetentionInput {
  session_id: string
  project_path: string
  first_prompt: string
  start_time: string
  last_activity?: string
}

function lastActivityMs(s: RetentionInput): number {
  const t = new Date(s.last_activity ?? s.start_time).getTime()
  return Number.isFinite(t) ? t : NaN
}

/**
 * When Claude Code will delete each session's files: `cleanupPeriodDays` (default 30,
 * minimum 1) after the session was last used, in a sweep after the next session starts.
 * https://code.claude.com/docs/en/settings-reference.md
 */
export function forecastRetention(
  sessions: RetentionInput[],
  cleanupPeriodDays: unknown,
  nowMs: number,
): RetentionForecast {
  const valid = typeof cleanupPeriodDays === 'number' && Number.isFinite(cleanupPeriodDays) && cleanupPeriodDays >= 1
  const periodDays = valid ? cleanupPeriodDays : DEFAULT_CLEANUP_PERIOD_DAYS
  const periodMs = periodDays * DAY_MS
  const weekFromNow = nowMs + 7 * DAY_MS

  const dated = sessions
    .map(s => ({ s, last: lastActivityMs(s) }))
    .filter(d => Number.isFinite(d.last))
    .map(d => ({ ...d, expires: d.last + periodMs }))
    .sort((a, b) => a.expires - b.expires)

  const soonest: RetentionSession[] = dated
    .filter(d => d.expires > nowMs)
    .slice(0, SOONEST_LIMIT)
    .map(d => ({
      session_id: d.s.session_id,
      project_path: d.s.project_path,
      first_prompt: d.s.first_prompt,
      expires_at: new Date(d.expires).toISOString(),
      expires_in_hours: Math.round((d.expires - nowMs) / 3_600_000),
    }))

  return {
    period_days: periodDays,
    is_default: cleanupPeriodDays === undefined,
    ...(cleanupPeriodDays !== undefined && !valid ? { invalid_value: cleanupPeriodDays } : {}),
    ...(dated.length > 0 ? { oldest_activity: new Date(dated[0].last).toISOString() } : {}),
    session_count: dated.length,
    overdue: dated.filter(d => d.expires <= nowMs).length,
    expiring_this_week: dated.filter(d => d.expires > nowMs && d.expires <= weekFromNow).length,
    soonest,
  }
}
