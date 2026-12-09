import Link from 'next/link'
import { Clock, Download, AlertTriangle } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { formatRelativeDate, pluralize, projectDisplayName } from '@/lib/decode'
import { cn } from '@/lib/utils'
import type { RetentionForecast } from '@/types/claude'

function timeUntil(hours: number): string {
  if (hours < 24) return `in ${hours}h`
  const days = Math.round(hours / 24)
  return `in ${days} ${pluralize(days, 'day')}`
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'warn' }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn('text-xl font-bold tabular-nums', tone === 'warn' && 'text-amber-600 dark:text-amber-400')}>{value}</p>
    </div>
  )
}

const WEEK_HOURS = 7 * 24

export function RetentionCard({ retention }: { retention: RetentionForecast }) {
  const atRisk = retention.overdue + retention.expiring_this_week
  const thisWeek = retention.soonest.filter(s => s.expires_in_hours <= WEEK_HOURS)
  const next = retention.soonest[0]
  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
          <div>
            <CardTitle>Session history</CardTitle>
            <CardDescription>
              Claude Code deletes a session&apos;s files {retention.period_days} {pluralize(retention.period_days, 'day')} after
              you last use it{retention.is_default
                ? '. That is the default; set cleanupPeriodDays in ~/.claude/settings.json to keep them longer.'
                : ', from cleanupPeriodDays in your settings.'}
            </CardDescription>
          </div>
          <Clock className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {retention.invalid_value !== undefined && (
          <p className="flex items-center gap-2 rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            cleanupPeriodDays is {JSON.stringify(retention.invalid_value)}, which Claude Code rejects (the minimum is 1).
            This forecast assumes the default of {retention.period_days} days.
          </p>
        )}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <Stat label="Sessions on disk" value={String(retention.session_count)} />
          <Stat label="Oldest last used" value={retention.oldest_activity ? formatRelativeDate(retention.oldest_activity) : '—'} />
          <Stat label="Deleted within 7 days" value={String(retention.expiring_this_week)} tone={retention.expiring_this_week > 0 ? 'warn' : undefined} />
          <Stat label="Past the limit" value={String(retention.overdue)} tone={retention.overdue > 0 ? 'warn' : undefined} />
        </div>
        {retention.overdue > 0 && (
          <p className="text-xs text-muted-foreground">
            {retention.overdue} {pluralize(retention.overdue, 'session is', 'sessions are')} already past the limit and
            will go in the sweep after your next Claude Code session starts.
          </p>
        )}
        {thisWeek.length === 0 && retention.overdue === 0 && next && (
          <p className="text-xs text-muted-foreground">Nothing is deleted this week. The next session goes {timeUntil(next.expires_in_hours)}.</p>
        )}
        {thisWeek.length > 0 && (
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground">Deleted next</p>
            {thisWeek.map(s => (
              <Link
                key={s.session_id}
                href={`/sessions/${s.session_id}`}
                className="flex items-center justify-between gap-4 rounded-md px-2 py-1.5 text-sm hover:bg-muted/60 transition-colors"
              >
                <span className="min-w-0 truncate">
                  <span className="font-mono text-xs text-muted-foreground mr-2">{projectDisplayName(s.project_path)}</span>
                  {s.first_prompt || <span className="text-muted-foreground">No prompt</span>}
                </span>
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{timeUntil(s.expires_in_hours)}</span>
              </Link>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <Button asChild size="sm" variant={atRisk > 0 ? 'default' : 'outline'}>
            <Link href="/export"><Download className="w-3.5 h-3.5" /> Export history</Link>
          </Button>
          <p className="text-xs text-muted-foreground">
            The same sweep clears file-history, plans, todos, shell snapshots and debug logs.
          </p>
        </div>
      </CardContent>
    </Card>
  )
}
