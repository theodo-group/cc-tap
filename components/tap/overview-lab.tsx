'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import type { CostAnalytics, SessionWithFacet } from '@/types/claude'
import type { InsightsResponse } from '@/app/api/insights/route'
import type { UsageResponse } from '@/app/usage/page'
import { Skeleton } from '@/components/ui/skeleton'
import { formatDuration, formatRelativeDate, pathToSlug, pluralize } from '@/lib/decode'
import { isScratchProject } from '@/lib/fold-tail'
import { ANOMALY_LOOKBACK_DAYS, ANOMALY_MEDIAN_MULTIPLE } from '@/lib/spend-anomaly'
import { DailyBars } from './daily-bars'
import { DeltaNote, Hero, LoadError, Notice, Section, StatStrip, TapLink, TapPage } from './primitives'
import { RangeToggle } from './range-toggle'
import { CopyResume } from './copy-resume'
import { dayWindowHref, lastDays, money, percent, timeUntil, useApi, useToday } from './data'

type Range = '30' | '90'
const RECENT_COUNT = 6
const USAGE_WARN_FRACTION = 0.7

export function OverviewLab() {
  const [range, setRange] = useState<Range>('30')
  const days = Number(range)
  const today = useToday()
  const all = useApi<CostAnalytics>('/api/costs?range=all')
  const inRange = useApi<CostAnalytics>(`/api/costs?range=${range}d`)
  const insights = useApi<InsightsResponse>(`/api/insights?days=${range}`)
  const usage = useApi<UsageResponse>('/api/usage')
  const sessions = useApi<{ sessions: SessionWithFacet[] }>('/api/sessions')

  const view = useMemo(() => {
    if (!all.data || !inRange.data || !today) return null
    const byDay = new Map(all.data.daily.map(d => [d.date, d.total]))
    const current = lastDays(days, today)
    const previous = lastDays(days, today, days)
    const spend = current.reduce((sum, d) => sum + (byDay.get(d) ?? 0), 0)
    const previousSpend = previous.reduce((sum, d) => sum + (byDay.get(d) ?? 0), 0)
    const tokens = inRange.data.models.reduce(
      (acc, m) => ({ read: acc.read + m.cache_read_tokens, all: acc.all + m.cache_read_tokens + m.cache_write_tokens + m.input_tokens + m.output_tokens }),
      { read: 0, all: 0 },
    )
    const projects = inRange.data.by_project.filter(p => !isScratchProject(p.slug))
    const top = [...projects].sort((a, b) => b.estimated_cost - a.estimated_cost)[0]
    return {
      spend,
      change: previousSpend > 0 ? ((spend - previousSpend) / previousSpend) * 100 : undefined,
      daily: current.map(date => ({ date, value: byDay.get(date) ?? 0 })),
      activeDays: current.filter(d => (byDay.get(d) ?? 0) > 0).length,
      cacheShare: tokens.all > 0 ? tokens.read / tokens.all : 0,
      savings: inRange.data.total_savings,
      top,
      topShare: top && inRange.data.total_cost > 0 ? top.estimated_cost / inRange.data.total_cost : 0,
      reported: inRange.data.sessions - inRange.data.sessions_estimated,
      sessionsInRange: inRange.data.sessions,
    }
  }, [all.data, inRange.data, days, today])

  const anomalies = insights.data?.anomalies ?? []
  const marks = new Map(anomalies.map(a => [a.date, `${(a.cost / a.baseline).toFixed(0)}×`]))
  const recent = useMemo(
    () => [...(sessions.data?.sessions ?? [])]
      .sort((a, b) => (b.last_activity ?? b.start_time).localeCompare(a.last_activity ?? a.start_time))
      .slice(0, RECENT_COUNT),
    [sessions.data],
  )
  const five = usage.data?.fiveHour

  return (
    <TapPage
      kicker="Overview"
      title={`Your last ${days} days`}
      lede="What Claude Code cost, what stood out, and where to pick up. Read from ~/.claude on this machine."
      actions={<RangeToggle label="Period" value={range} onChange={setRange} options={[{ value: '30', label: '30 days' }, { value: '90', label: '90 days' }]} />}
    >
      {(all.error || inRange.error) && <LoadError what="costs" error={all.error ?? inRange.error} />}
      {!view ? <HeroSkeleton /> : (
        <Hero
          label={`Estimated spend, last ${days} days`}
          value={money(view.spend)}
          punch={<DeltaNote changePct={view.change} goodWhen="down" against={`the ${days} days before`} />}
        >
          {anomalies.length > 0 && (
            <p className="text-sm text-tap-ink-2">
              {anomalies.length} of the last {ANOMALY_LOOKBACK_DAYS} days cost far more than usual.{' '}
              <TapLink href="/lab/insights">See which <ArrowRight aria-hidden className="size-3.5" /></TapLink>
            </p>
          )}
        </Hero>
      )}

      {five && five.fraction >= USAGE_WARN_FRACTION && (
        <Notice tone={five.fraction >= 0.9 ? 'bad' : 'warn'} title={`5-hour window ${percent(five.fraction)} used`} action={<TapLink href="/usage">Open Usage</TapLink>}>
          Resets in {timeUntil(five.resetMs, usage.data!.now)}. Estimated against the {usage.data!.plan} plan&apos;s {money(five.capUSD)} cap{usage.data!.caps.cap5hCalibrated ? '' : ', which has not been calibrated to your account'}.
        </Notice>
      )}

      {view && (
        <StatStrip
          items={[
            { label: 'Sessions', value: view.sessionsInRange.toLocaleString('en-US'), note: `${view.activeDays} active ${pluralize(view.activeDays, 'day')}`, href: '/sessions' },
            { label: 'Tokens served from cache', value: percent(view.cacheShare, 1), note: `${money(view.savings)} less than uncached` },
            {
              label: '5-hour window',
              value: five ? percent(five.fraction) : '…',
              note: five ? `resets in ${timeUntil(five.resetMs, usage.data!.now)}` : 'loading',
              href: '/usage',
            },
            {
              label: 'Most expensive project',
              value: view.top?.display_name ?? 'none',
              note: view.top ? `${percent(view.topShare)} of spend` : undefined,
              href: view.top ? `/projects/${encodeURIComponent(pathToSlug(view.top.slug))}` : undefined,
            },
          ]}
        />
      )}

      <Section kicker="Spend" title="Day by day" aside={<TapLink href="/lab/costs">Break it down <ArrowRight aria-hidden className="size-3.5" /></TapLink>}>
        {view ? (
          <DailyBars
            days={view.daily}
            marks={marks}
            hrefFor={dayWindowHref}
            format={money}
            unitPrefix="$"
            caption={`Estimated spend per day over the last ${days} days; orange bars are days far above the usual daily spend`}
          />
        ) : <Skeleton className="h-56 w-full" />}
        {anomalies.length > 0 && (
          <p className="text-xs text-tap-ink-2">
            <span aria-hidden className="mr-1.5 inline-block size-2.5 rounded-sm bg-tap-series-1 align-middle" />
            Only the last {ANOMALY_LOOKBACK_DAYS} days are checked: an orange day cost at least {ANOMALY_MEDIAN_MULTIPLE}× the median day before it, and its label says how many times.
          </p>
        )}
      </Section>

      <Section kicker="Sessions" title="Pick up where you left off" aside={<TapLink href="/sessions">All sessions <ArrowRight aria-hidden className="size-3.5" /></TapLink>}>
        {sessions.error && !sessions.data ? <LoadError what="sessions" error={sessions.error} /> : sessions.data ? (
          <ol className="divide-y divide-tap-line border-y border-tap-line">
            {recent.map(s => {
              const title = s.ai_title ?? `Untitled session ${s.session_id.slice(0, 8)}`
              return (
                <li key={s.session_id} className="flex items-center gap-2">
                  <Link href={`/sessions/${s.session_id}`} className="grid min-w-0 flex-1 grid-cols-[1fr_auto] items-baseline gap-x-6 gap-y-0.5 py-3 transition-colors hover:text-tap-accent focus-visible:outline-2 focus-visible:outline-tap-accent md:grid-cols-[1fr_10rem_6rem_5rem]">
                    <span className="truncate font-medium">{title}</span>
                    <span className="truncate text-sm text-tap-ink-2 max-md:col-start-1 max-md:row-start-2">{s.project_path.split('/').filter(Boolean).pop()}</span>
                    <span className="text-right text-sm text-tap-ink-2 max-md:row-start-2">{formatRelativeDate(s.last_activity ?? s.start_time)}</span>
                    <span className="text-right text-sm font-semibold text-tap-ink [font-variant-numeric:tabular-nums] max-md:col-start-2 max-md:row-start-1">
                      {money(s.estimated_cost ?? 0)}
                      <span className="sr-only">, {formatDuration(s.duration_minutes ?? 0)} long</span>
                    </span>
                  </Link>
                  <CopyResume sessionId={s.session_id} title={title} />
                </li>
              )
            })}
          </ol>
        ) : <Skeleton className="h-64 w-full" />}
      </Section>

      {view && (
        <p className="border-t border-tap-line pt-4 text-xs text-tap-ink-2">
          Costs are diagnostics, not invoices: {view.reported.toLocaleString('en-US')} of {view.sessionsInRange.toLocaleString('en-US')} sessions use the cost Claude Code reported; the rest are priced from the rate table.
        </p>
      )}
    </TapPage>
  )
}

function HeroSkeleton() {
  return (
    <div className="space-y-3">
      <Skeleton className="h-4 w-48" />
      <Skeleton className="h-16 w-64" />
      <Skeleton className="h-6 w-80" />
    </div>
  )
}
