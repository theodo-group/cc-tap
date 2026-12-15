'use client'

import { useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, Check, CircleCheck, Clock, Copy, Download } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { pluralize, projectDisplayName } from '@/lib/decode'
import { cn } from '@/lib/utils'
import type { RetentionBucket, RetentionForecast, RetentionSession } from '@/types/claude'

const WEEK_DAYS = 7
const YEAR_DAYS = 365
const COPIED_RESET_MS = 1500
const TIMELINE_HEIGHT = 72
const MIN_WEEK_MARK_PCT = 10

function sessions(count: number): string {
  return `${count} ${pluralize(count, 'session')}`
}

function days(count: number): string {
  return `${count} ${pluralize(count, 'day')}`
}

function timeUntil(session: RetentionSession): string {
  if (session.due === 'overdue') return 'next start'
  if (session.expires_in_hours < 24) return `in ${session.expires_in_hours}h`
  return `in ${days(Math.round(session.expires_in_hours / 24))}`
}

function bucketLabel(bucket: RetentionBucket): string {
  const from = Math.round(bucket.from_day)
  const to = Math.round(bucket.to_day)
  if (to - from > 1) return `In ${from} to ${days(to)}`
  if (from === 0) return 'In the next 24 hours'
  return `In ${days(from)}`
}

function moreToGo(retention: RetentionForecast, listed: RetentionSession[]): string {
  const moreOverdue = retention.overdue - listed.filter(s => s.due === 'overdue').length
  const moreThisWeek = retention.expiring_this_week - listed.filter(s => s.due === 'this_week').length
  return [
    moreOverdue > 0 && `${moreOverdue} more when Claude Code next starts`,
    moreThisWeek > 0 && `${moreThisWeek} more within ${days(WEEK_DAYS)}`,
  ].filter(Boolean).join(' and ')
}

function barHeight(count: number, max: number): string {
  if (count === 0) return '0%'
  return `${Math.max((count / max) * 100, 4)}%`
}

function Headline({ retention }: { retention: RetentionForecast }) {
  const atRisk = retention.overdue + retention.expiring_this_week
  const next = retention.soonest[0]
  if (retention.session_count === 0) {
    return <p className="text-xl font-bold">No sessions on disk</p>
  }
  if (atRisk === 0) {
    return (
      <div>
        <p className="flex items-center gap-2 text-xl font-bold">
          <CircleCheck aria-hidden className="size-5 shrink-0 text-tap-good" />
          Nothing is deleted in the next {WEEK_DAYS} days
        </p>
        {next && (
          <p className="text-sm text-muted-foreground">
            The first of your {sessions(retention.session_count)} goes {timeUntil(next)}.
          </p>
        )}
      </div>
    )
  }
  return (
    <div>
      <p className="flex items-center gap-2 text-xl font-bold">
        <AlertTriangle aria-hidden className="size-5 shrink-0 text-tap-warn" />
        <span>
        <span className="text-tap-warn tabular-nums">{atRisk}</span> of your {sessions(retention.session_count)}{' '}
        {pluralize(atRisk, 'is', 'are')} deleted within {WEEK_DAYS} days
        </span>
      </p>
      <p className="text-sm text-muted-foreground">
        Once deleted, a session can no longer be opened, resumed or counted here. To keep {pluralize(atRisk, 'it', 'them')},
        use one of the two options below {deadline(retention)}.
      </p>
    </div>
  )
}

function Breakdown({ retention }: { retention: RetentionForecast }) {
  const later = retention.session_count - retention.overdue - retention.expiring_this_week
  const groups = [
    {
      swatch: 'bg-tap-bad',
      count: retention.overdue,
      when: 'when Claude Code next starts',
      note: `already past ${days(retention.period_days)}`,
    },
    { swatch: 'bg-tap-warn', count: retention.expiring_this_week, when: `in the next ${WEEK_DAYS} days`, note: 'unless you use them again' },
    { swatch: 'bg-tap-ink-3', count: later, when: 'later', note: `kept for more than ${WEEK_DAYS} days` },
  ]
  return (
    <dl className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-3">
      {groups.map(g => (
        <div key={g.when} className={cn('flex items-start gap-2', g.count === 0 && 'opacity-50')}>
          <span aria-hidden className={cn('mt-1.5 size-2 shrink-0 rounded-xs', g.swatch)} />
          <div>
            <dt className="text-sm">
              <span className="font-bold tabular-nums">{g.count}</span> {g.when}
            </dt>
            <dd className="text-xs text-muted-foreground">{g.note}</dd>
          </div>
        </div>
      ))}
    </dl>
  )
}

function Timeline({ retention }: { retention: RetentionForecast }) {
  const { timeline, overdue } = retention
  const max = Math.max(1, ...timeline.map(b => b.count))
  const weekPct = (WEEK_DAYS / retention.period_days) * 100
  const later = timeline.filter(b => b.count > 0).map(b => `${b.count} ${bucketLabel(b).toLowerCase()}`)
  const weekMark = weekPct >= MIN_WEEK_MARK_PCT && weekPct <= 50 ? weekPct : undefined
  return (
    <figure>
      <figcaption className="sr-only">
        When each session is deleted: {[`${overdue} at the next Claude Code start`, ...later].join(', ')}.
      </figcaption>
      <div aria-hidden className="flex gap-3">
        {overdue > 0 && (
          <div className="w-14 shrink-0">
            <div className="flex items-end border-b border-tap-line-strong" style={{ height: TIMELINE_HEIGHT }} title={`At the next Claude Code start: ${sessions(overdue)}`}>
              <div className="flex h-full w-full items-center justify-center rounded-t-xs border border-b-0 border-tap-bad bg-tap-bad/15 text-sm font-bold tabular-nums text-tap-bad">
                {overdue}
              </div>
            </div>
            <p className="mt-1.5 text-center text-xs text-muted-foreground">next start</p>
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="relative border-b border-tap-line-strong" style={{ height: TIMELINE_HEIGHT }}>
            {weekMark !== undefined && (
              <div className="absolute inset-y-0 border-l border-dashed border-tap-line-strong" style={{ left: `${weekMark}%` }} />
            )}
            <div className="absolute inset-0 flex items-end gap-[2px]">
              {timeline.map(b => (
                <div key={b.from_day} className="flex h-full min-w-0 flex-1 items-end" title={`${bucketLabel(b)}: ${sessions(b.count)}`}>
                  <div className="flex w-full flex-col-reverse overflow-hidden rounded-t-xs" style={{ height: barHeight(b.count, max) }}>
                    <div className="shrink-0 bg-tap-warn" style={{ height: `${(b.this_week / Math.max(b.count, 1)) * 100}%` }} />
                    <div className="min-h-0 flex-1 bg-tap-ink-3" />
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="relative mt-1.5 h-4 text-xs text-muted-foreground">
            <span className="absolute left-0">today</span>
            {weekMark !== undefined && (
              <span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${weekMark}%` }}>{days(WEEK_DAYS)}</span>
            )}
            <span className="absolute right-0 whitespace-nowrap">{days(Math.round(retention.period_days))}</span>
          </div>
        </div>
      </div>
    </figure>
  )
}

function shortDay(iso: string): string {
  return new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function deadline(retention: RetentionForecast): string {
  const next = retention.soonest[0]
  if (retention.overdue > 0 || !next) return 'before Claude Code next starts'
  if (next.expires_in_hours < 24) return `within ${next.expires_in_hours}h`
  return `within ${days(Math.floor(next.expires_in_hours / 24))}`
}

function longerPeriodPrompt(retention: RetentionForecast): string {
  const longer = retention.period_days < YEAR_DAYS ? YEAR_DAYS : retention.period_days * 2
  return `Set cleanupPeriodDays to ${longer} in ~/.claude/settings.json`
}

function CopyPrompt({ prompt }: { prompt: string }) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    const written = await navigator.clipboard?.writeText(prompt).then(() => true, () => false)
    if (!written) return
    setCopied(true)
    window.setTimeout(() => setCopied(false), COPIED_RESET_MS)
  }

  const Icon = copied ? Check : Copy
  return (
    <div className="space-y-2">
      <blockquote className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs leading-5">{prompt}</blockquote>
      <Button type="button" size="sm" variant="outline" onClick={copy}>
        <Icon aria-hidden className="size-3.5" />
        <span aria-live="polite">{copied ? 'Copied' : 'Copy prompt'}</span>
      </Button>
    </div>
  )
}

function KeepOptions({ retention }: { retention: RetentionForecast }) {
  const atRisk = retention.overdue + retention.expiring_this_week
  const offersLongerPeriod = atRisk > 0 || retention.is_default
  return (
    <div className={cn('grid gap-6 border-t border-border pt-4', offersLongerPeriod && 'sm:grid-cols-2')}>
      <div className="space-y-2">
        <p className="text-sm font-medium">Keep a copy</p>
        <p className="text-xs text-muted-foreground">
          An export keeps each session&apos;s stats and metadata after the files are gone, not its transcript.
        </p>
        <Button asChild size="sm" variant={atRisk > 0 ? 'default' : 'outline'}>
          <Link href="/export"><Download className="w-3.5 h-3.5" /> Export history</Link>
        </Button>
      </div>
      {offersLongerPeriod && (
        <div className="space-y-2">
          <p className="text-sm font-medium">Keep them longer</p>
          <p className="text-xs text-muted-foreground">
            Paste this prompt into Claude Code and it changes its own setting; cc-tap never edits that file. Change the
            number to keep sessions for as long as you like.
          </p>
          <CopyPrompt prompt={longerPeriodPrompt(retention)} />
          {retention.overdue > 0 && (
            <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
              <AlertTriangle aria-hidden className="mt-0.5 size-3.5 shrink-0 text-tap-warn" />
              Paste it into a session that is already open: starting a new one first deletes the{' '}
              {sessions(retention.overdue)} already past the limit.
            </p>
          )}
        </div>
      )}
    </div>
  )
}

export function RetentionCard({ retention }: { retention: RetentionForecast }) {
  const atRisk = retention.overdue + retention.expiring_this_week
  const firstToGo = retention.soonest.filter(s => s.due !== 'later')
  const more = moreToGo(retention, firstToGo)
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col items-start gap-3 sm:flex-row sm:justify-between sm:gap-4">
          <div>
            <CardTitle>Session history</CardTitle>
            <CardDescription>
              Claude Code deletes a session&apos;s files {days(retention.period_days)} after you last use it. The deletion runs
              when Claude Code starts, never while it is closed.
            </CardDescription>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-sm border border-border px-2 py-1 font-mono text-xs text-muted-foreground">
            <Clock aria-hidden className="size-3.5" />
            kept {days(retention.period_days)}{retention.is_default && ' · default'}
          </span>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {retention.invalid_value !== undefined && (
          <p className="flex items-center gap-2 rounded-md border border-tap-warn/40 bg-tap-warn/10 px-3 py-2 text-xs">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            cleanupPeriodDays is {JSON.stringify(retention.invalid_value)}, which Claude Code rejects (the minimum is 1).
            This forecast assumes the default of {retention.period_days} days.
          </p>
        )}
        <Headline retention={retention} />
        {retention.session_count > 0 && (
          <div className="space-y-4">
            <Timeline retention={retention} />
            {atRisk > 0 && <Breakdown retention={retention} />}
          </div>
        )}
        {firstToGo.length > 0 && (
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground">First to go</p>
            {firstToGo.map(s => (
              <Link
                key={s.session_id}
                href={`/sessions/${s.session_id}`}
                className="-mx-2 flex items-center gap-3 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-muted/60 focus-visible:bg-muted/60"
              >
                <span aria-hidden className={cn('size-2 shrink-0 rounded-xs', s.due === 'overdue' ? 'bg-tap-bad' : 'bg-tap-warn')} />
                <span className="w-20 shrink-0 text-xs tabular-nums text-muted-foreground">{timeUntil(s)}</span>
                <span className="shrink-0 font-medium">{projectDisplayName(s.project_path)}</span>
                <span className="min-w-0 flex-1 truncate text-muted-foreground">{s.ai_title || s.first_prompt || 'Untitled session'}</span>
                {s.git_branch && <span className="hidden max-w-48 shrink-0 truncate font-mono text-xs text-muted-foreground md:block">{s.git_branch}</span>}
                <span className="hidden shrink-0 text-xs tabular-nums text-muted-foreground sm:block">
                  last used {shortDay(s.last_activity)} · {s.user_message_count} {pluralize(s.user_message_count, 'prompt')}
                </span>
              </Link>
            ))}
            {more && (
              <p className="pt-1 text-xs text-muted-foreground">and {more}.</p>
            )}
          </div>
        )}
        <KeepOptions retention={retention} />
        <p className="text-xs text-muted-foreground">
          The same deletion clears each session&apos;s file-history, plans, todos, shell snapshots and debug logs.
        </p>
      </CardContent>
    </Card>
  )
}
