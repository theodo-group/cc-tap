import type { RetentionBucket, RetentionDue, RetentionForecast, RetentionSession } from '@/types/claude'

export const DEFAULT_CLEANUP_PERIOD_DAYS = 30
const DAY_MS = 86_400_000
const SOONEST_LIMIT = 5
const WEEK_DAYS = 7
const MAX_TIMELINE_BUCKETS = 30

export interface RetentionInput {
  session_id: string
  project_path: string
  first_prompt: string
  start_time: string
  last_activity?: string
  ai_title?: string
  git_branch?: string
  user_message_count?: number
}

function dueAt(expires: number, nowMs: number): RetentionDue {
  if (expires <= nowMs) return 'overdue'
  return expires <= nowMs + WEEK_DAYS * DAY_MS ? 'this_week' : 'later'
}

function deletionTimeline(expiries: number[], periodDays: number, nowMs: number): RetentionBucket[] {
  const bucketCount = Math.min(MAX_TIMELINE_BUCKETS, Math.ceil(periodDays))
  const bucketDays = periodDays / bucketCount
  const buckets: RetentionBucket[] = Array.from({ length: bucketCount }, (_, i) => ({
    from_day: i * bucketDays,
    to_day: i === bucketCount - 1 ? periodDays : (i + 1) * bucketDays,
    count: 0,
    this_week: 0,
  }))
  for (const expires of expiries) {
    const due = dueAt(expires, nowMs)
    if (due === 'overdue') continue
    const index = Math.floor((expires - nowMs) / DAY_MS / bucketDays)
    const bucket = buckets[Math.min(index, bucketCount - 1)]
    bucket.count++
    if (due === 'this_week') bucket.this_week++
  }
  return buckets
}

function lastActivityMs(s: RetentionInput): number {
  const t = new Date(s.last_activity ?? s.start_time).getTime()
  return Number.isFinite(t) ? t : NaN
}

/**
 * When Claude Code will delete each session's files: `cleanupPeriodDays` (default 30,
 * minimum 1) after the session was last used, in a sweep after the next session starts.
 * `soonest` leads with the sessions already past the period (`due` is `overdue`);
 * `timeline` splits the period from now into equal buckets, so it holds every session that is not.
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

  const dated = sessions
    .map(s => ({ s, last: lastActivityMs(s) }))
    .filter(d => Number.isFinite(d.last))
    .map(d => ({ ...d, expires: d.last + periodMs, due: dueAt(d.last + periodMs, nowMs) }))
    .sort((a, b) => a.expires - b.expires)

  const soonest: RetentionSession[] = dated
    .slice(0, SOONEST_LIMIT)
    .map(d => ({
      session_id: d.s.session_id,
      project_path: d.s.project_path,
      first_prompt: d.s.first_prompt,
      ...(d.s.ai_title ? { ai_title: d.s.ai_title } : {}),
      ...(d.s.git_branch ? { git_branch: d.s.git_branch } : {}),
      last_activity: new Date(d.last).toISOString(),
      user_message_count: d.s.user_message_count ?? 0,
      expires_at: new Date(d.expires).toISOString(),
      expires_in_hours: Math.ceil((d.expires - nowMs) / 3_600_000),
      due: d.due,
    }))

  return {
    period_days: periodDays,
    is_default: cleanupPeriodDays === undefined,
    ...(cleanupPeriodDays !== undefined && !valid ? { invalid_value: cleanupPeriodDays } : {}),
    ...(dated.length > 0 ? { oldest_activity: new Date(dated[0].last).toISOString() } : {}),
    session_count: dated.length,
    overdue: dated.filter(d => d.due === 'overdue').length,
    expiring_this_week: dated.filter(d => d.due === 'this_week').length,
    soonest,
    timeline: deletionTimeline(dated.map(d => d.expires), periodDays, nowMs),
  }
}
