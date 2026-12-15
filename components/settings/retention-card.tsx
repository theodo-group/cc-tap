'use client'

import { useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, Check, Clock, Copy, Download } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { pluralize, projectDisplayName } from '@/lib/decode'
import { cn } from '@/lib/utils'
import type { RetentionBucket, RetentionForecast } from '@/types/claude'

const WEEK_DAYS = 7
const WEEK_HOURS = WEEK_DAYS * 24
const LONGER_PERIOD_DAYS = 365
const COPIED_RESET_MS = 1500
const TIMELINE_HEIGHT = 72

function sessions(count: number): string {
  return `${count} ${pluralize(count, 'session')}`
}

function days(count: number): string {
  return `${count} ${pluralize(count, 'day')}`
}

function timeUntil(hours: number): string {
  if (hours <= 0) return 'next start'
  if (hours < 24) return `in ${hours}h`
  return `in ${days(Math.round(hours / 24))}`
}

function bucketLabel(bucket: RetentionBucket): string {
  if (bucket.to_day - bucket.from_day > 1) return `In ${bucket.from_day} to ${days(bucket.to_day)}`
  if (bucket.from_day === 0) return 'In the next 24 hours'
  return `In ${days(bucket.from_day)}`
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
        <p className="text-xl font-bold">Nothing is deleted in the next {WEEK_DAYS} days</p>
        {next && (
          <p className="text-sm text-muted-foreground">
            The first of your {sessions(retention.session_count)} goes {timeUntil(next.expires_in_hours)}.
          </p>
        )}
      </div>
    )
  }
  return (
    <div>
      <p className="text-xl font-bold">
        <span className="text-tap-warn tabular-nums">{atRisk}</span> of your {sessions(retention.session_count)}{' '}
        {pluralize(atRisk, 'is', 'are')} deleted within {WEEK_DAYS} days
      </p>
      <p className="text-sm text-muted-foreground">
        Once deleted, a session can no longer be opened, resumed or counted here.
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
  const spanDays = timeline.at(-1)?.to_day ?? retention.period_days
  const lastDay = Math.ceil(retention.period_days)
  const weekMark = spanDays > WEEK_DAYS * 2 ? (WEEK_DAYS / spanDays) * 100 : undefined
  return (
    <figure>
      <figcaption className="sr-only">
        When each session is deleted: {overdue} at the next Claude Code start, then{' '}
        {timeline.filter(b => b.count > 0).map(b => `${b.count} ${bucketLabel(b).toLowerCase()}`).join(', ')}.
      </figcaption>
      <div aria-hidden className="flex gap-3">
        <div className="w-14 shrink-0">
          <div className="flex items-end border-b border-tap-line-strong" style={{ height: TIMELINE_HEIGHT }} title={`At the next Claude Code start: ${sessions(overdue)}`}>
            <div
              className={cn(
                'flex h-full w-full items-center justify-center rounded-t-xs border border-b-0 text-sm font-bold tabular-nums',
                overdue > 0 ? 'border-tap-bad bg-tap-bad/15 text-tap-bad' : 'border-dashed border-tap-line-strong text-muted-foreground',
              )}
            >
              {overdue}
            </div>
          </div>
          <p className="mt-1.5 text-center text-xs text-muted-foreground">next start</p>
        </div>
        <div className="min-w-0 flex-1">
          <div className="relative border-b border-tap-line-strong" style={{ height: TIMELINE_HEIGHT }}>
            {weekMark !== undefined && (
              <div className="absolute inset-y-0 border-l border-dashed border-tap-line-strong" style={{ left: `${weekMark}%` }} />
            )}
            <div className="absolute inset-0 flex items-end gap-[2px]">
              {timeline.map(b => (
                <div key={b.from_day} className="flex h-full min-w-0 flex-1 items-end" title={`${bucketLabel(b)}: ${sessions(b.count)}`}>
                  <div
                    className={cn('w-full rounded-t-xs', b.from_day < WEEK_DAYS ? 'bg-tap-warn' : 'bg-tap-ink-3')}
                    style={{ height: barHeight(b.count, max) }}
                  />
                </div>
              ))}
            </div>
          </div>
          <div className="relative mt-1.5 h-4 text-xs text-muted-foreground">
            <span className="absolute left-0">today</span>
            {weekMark !== undefined && (
              <span className="absolute -translate-x-1/2 whitespace-nowrap" style={{ left: `${weekMark}%` }}>{days(WEEK_DAYS)}</span>
            )}
            <span className="absolute right-0 whitespace-nowrap">{days(lastDay)}</span>
          </div>
        </div>
      </div>
    </figure>
  )
}

function CopySetting({ periodDays }: { periodDays: number }) {
  const [copied, setCopied] = useState(false)
  const setting = `"cleanupPeriodDays": ${periodDays}`

  async function copy() {
    await navigator.clipboard.writeText(setting)
    setCopied(true)
    window.setTimeout(() => setCopied(false), COPIED_RESET_MS)
  }

  const Icon = copied ? Check : Copy
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={`Copy ${setting}`}
      className="inline-flex items-center gap-2 rounded-md border border-border bg-muted/40 px-2.5 py-1.5 font-mono text-xs transition-[color,background-color,scale] duration-150 ease-out hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring active:scale-[0.97]"
    >
      <span>{setting}</span>
      <Icon aria-hidden className="size-3.5 text-muted-foreground" />
      <span aria-live="polite" className="sr-only">{copied ? 'Copied' : ''}</span>
    </button>
  )
}

export function RetentionCard({ retention }: { retention: RetentionForecast }) {
  const atRisk = retention.overdue + retention.expiring_this_week
  const firstToGo = retention.soonest.filter(s => s.expires_in_hours <= WEEK_HOURS)
  const notListed = atRisk - firstToGo.length
  const longerPeriod = Math.max(LONGER_PERIOD_DAYS, retention.period_days * 2)
  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-4">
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
            <Breakdown retention={retention} />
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
                <span aria-hidden className={cn('size-2 shrink-0 rounded-xs', s.expires_in_hours <= 0 ? 'bg-tap-bad' : 'bg-tap-warn')} />
                <span className="w-20 shrink-0 text-xs tabular-nums text-muted-foreground">{timeUntil(s.expires_in_hours)}</span>
                <span className="min-w-0 flex-1 truncate">{s.first_prompt || <span className="text-muted-foreground">No prompt</span>}</span>
                <span className="shrink-0 font-mono text-xs text-muted-foreground">{projectDisplayName(s.project_path)}</span>
              </Link>
            ))}
            {notListed > 0 && (
              <p className="pt-1 text-xs text-muted-foreground">and {notListed} more within {WEEK_DAYS} days.</p>
            )}
          </div>
        )}
        <div className="grid gap-6 border-t border-border pt-4 sm:grid-cols-2">
          <div className="space-y-2">
            <p className="text-sm font-medium">Keep a copy</p>
            <p className="text-xs text-muted-foreground">
              An export keeps each session&apos;s stats and metadata after the files are gone, not its transcript.
            </p>
            <Button asChild size="sm" variant={atRisk > 0 ? 'default' : 'outline'}>
              <Link href="/export"><Download className="w-3.5 h-3.5" /> Export history</Link>
            </Button>
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">Keep them longer</p>
            <p className="text-xs text-muted-foreground">
              Set this in ~/.claude/settings.json before Claude Code next starts. cc-tap never edits that file.
            </p>
            <CopySetting periodDays={longerPeriod} />
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          The same deletion clears each session&apos;s file-history, plans, todos, shell snapshots and debug logs.
        </p>
      </CardContent>
    </Card>
  )
}
