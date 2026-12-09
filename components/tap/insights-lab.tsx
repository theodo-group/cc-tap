'use client'

import { useId, useState } from 'react'
import Link from 'next/link'
import { ArrowRight, CircleAlert, Info, TriangleAlert } from 'lucide-react'
import type { CostAnalytics } from '@/types/claude'
import type { InsightsResponse, BudgetStatus } from '@/app/api/insights/route'
import type { Insight } from '@/lib/insights'
import { apiFetch } from '@/lib/base-path'
import { pluralize } from '@/lib/decode'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
import { ANOMALY_LOOKBACK_DAYS } from '@/lib/spend-anomaly'
import { DailyBars } from './daily-bars'
import { Hero, LoadError, Notice, Section, TapPage } from './primitives'
import { RangeToggle } from './range-toggle'
import { dayWindowHref, lastDays, money, useApi, useToday } from './data'

type Range = '7' | '30' | '90'
const PLAN_INSIGHT_ID = 'plan-optimizer'

const SEVERITY: Record<Insight['severity'], { label: string; icon: typeof Info; bar: string; text: string }> = {
  high: { label: 'High impact', icon: CircleAlert, bar: 'bg-tap-bad', text: 'text-tap-bad' },
  medium: { label: 'Medium impact', icon: TriangleAlert, bar: 'bg-tap-warn', text: 'text-tap-warn' },
  info: { label: 'For your information', icon: Info, bar: 'bg-tap-ink-3', text: 'text-tap-ink-2' },
}

export function InsightsLab() {
  const [range, setRange] = useState<Range>('30')
  const days = Number(range)
  const today = useToday()
  const insights = useApi<InsightsResponse>(`/api/insights?days=${range}`)
  const costs = useApi<CostAnalytics>(`/api/costs?range=${days === 90 ? '90d' : '30d'}`)
  const data = insights.data

  const byDay = new Map((costs.data?.daily ?? []).map(d => [d.date, d.total]))
  const daily = costs.data && today ? lastDays(days, today).map(date => ({ date, value: byDay.get(date) ?? 0 })) : null
  const anomalies = [...(data?.anomalies ?? [])].sort((a, b) => b.cost / b.baseline - a.cost / a.baseline)
  const marks = new Map(anomalies.map(a => [a.date, `${(a.cost / a.baseline).toFixed(0)}×`]))
  const suggestions = [...(data?.insights ?? [])].sort((a, b) => b.monthly_savings_usd - a.monthly_savings_usd)
  const habits = suggestions.filter(s => s.id !== PLAN_INSIGHT_ID)
  const habitSavings = habits.reduce((sum, s) => sum + s.monthly_savings_usd, 0)
  const planTip = suggestions.find(s => s.id === PLAN_INSIGHT_ID)

  return (
    <TapPage
      kicker="Insights"
      title="Can this cost less?"
      lede={`Rule-based checks over the last ${days} days. Savings are estimates at API list prices, not invoices.`}
      actions={<RangeToggle label="Period" value={range} onChange={setRange} options={[{ value: '7', label: '7 days' }, { value: '30', label: '30 days' }, { value: '90', label: '90 days' }]} />}
    >
      {insights.error && !data && <LoadError what="insights" error={insights.error} />}
      {!data ? <Skeleton className="h-36 w-80" /> : (
        <Hero
          label="API-priced run rate, per month"
          value={money(data.monthly_run_rate)}
          punch={habitSavings > 0
            ? <>Changing {habits.length === 1 ? 'one habit' : `${habits.length} habits`} below could save about {money(habitSavings)} a month</>
            : planTip
              ? <>How you work looks efficient; the only lever is how you pay</>
              : <>Nothing to act on in this period</>}
        >
          <p className="text-sm text-tap-ink-2">{money(data.window_cost)} spent in the last {days} days, scaled to 30.</p>
        </Hero>
      )}

      {data && <BudgetPanel budget={data.budget} onSaved={() => insights.mutate()} />}

      <Section kicker="Suggestions" title={habits.length ? `${habits.length} ${pluralize(habits.length, 'habit')} worth changing` : planTip ? 'No habit to change, one billing tip' : 'Nothing worth changing'}>
        {!data ? <Skeleton className="h-32" /> : suggestions.length === 0 ? (
          <p className="text-sm text-tap-ink-2">No rule fired for this period: cache use, model choice and compaction all look normal.</p>
        ) : (
          <ul className="space-y-3">
            {suggestions.map(s => {
              const sev = SEVERITY[s.severity]
              const Icon = sev.icon
              return (
                <li key={s.id} className="relative overflow-hidden rounded-lg border border-tap-line bg-tap-surface py-4 pl-5 pr-4">
                  <span aria-hidden className={cn('absolute inset-y-0 left-0 w-1', sev.bar)} />
                  <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <h3 className="text-base font-semibold text-tap-ink">{s.title}</h3>
                    {s.monthly_savings_usd > 0 && (
                      <p className="text-sm font-semibold text-tap-good">
                        {s.id === PLAN_INSIGHT_ID ? 'only if you pay by API key: ' : ''}saves ~{money(s.monthly_savings_usd)}/month
                      </p>
                    )}
                  </div>
                  <p className={cn('mt-1 flex items-center gap-1.5 text-xs font-semibold', sev.text)}>
                    <Icon aria-hidden className="size-3.5" />
                    {sev.label}
                    {s.affected_sessions > 0 && <span className="font-normal text-tap-ink-2">· {s.affected_sessions} {pluralize(s.affected_sessions, 'session')}</span>}
                  </p>
                  <p className="mt-2 max-w-3xl text-sm leading-relaxed text-tap-ink-2">{s.detail}</p>
                </li>
              )
            })}
          </ul>
        )}
      </Section>

      <Section kicker="Anomalies" title={anomalies.length ? `${anomalies.length} of the last ${ANOMALY_LOOKBACK_DAYS} days far above the usual` : `No unusual days in the last ${ANOMALY_LOOKBACK_DAYS} days`}>
        {daily ? (
          <DailyBars
            days={daily}
            marks={marks}
            hrefFor={dayWindowHref}
            format={money}
            unitPrefix="$"
            caption={`Estimated spend per day over the last ${days} days; orange bars are spend anomalies, labelled with their multiple of the trailing median day`}
          />
        ) : <Skeleton className="h-56" />}
        {anomalies.length > 0 && (
          <ol className="divide-y divide-tap-line border-y border-tap-line">
            {anomalies.map(a => (
              <li key={a.date}>
                <Link href={dayWindowHref(a.date)} className="grid grid-cols-[7rem_1fr_auto] items-baseline gap-4 py-2.5 text-sm transition-colors hover:bg-tap-sunken focus-visible:outline-2 focus-visible:outline-tap-accent">
                  <span className="font-medium text-tap-ink">{new Date(`${a.date}T00:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}</span>
                  <span className="text-tap-ink-2">
                    <span className="font-semibold text-tap-ink">{money(a.cost)}</span>, {(a.cost / a.baseline).toFixed(1)}× the median day before it ({money(a.baseline)})
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-tap-accent">Sessions <ArrowRight aria-hidden className="size-3.5" /></span>
                </Link>
              </li>
            ))}
          </ol>
        )}
      </Section>
    </TapPage>
  )
}

function BudgetPanel({ budget, onSaved }: { budget: BudgetStatus | null; onSaved: () => void }) {
  const inputId = useId()
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(budget ? String(budget.monthly_budget_usd) : '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function save(amount: number | null) {
    setSaving(true)
    setError('')
    try {
      const res = await apiFetch('/api/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ monthly_budget_usd: amount }),
      })
      if (!res.ok) throw new Error(`Saving the budget failed (${res.status})`)
      setEditing(false)
      onSaved()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  if (budget && !editing) {
    const over = budget.projected_month_cost > budget.monthly_budget_usd
    return (
      <Notice
        tone={over ? 'bad' : 'info'}
        title={`${money(budget.month_to_date_cost)} of your ${money(budget.monthly_budget_usd)} monthly budget used`}
        action={<Button variant="outline" size="sm" onClick={() => setEditing(true)}>Change budget</Button>}
      >
        At this pace the month ends near {money(budget.projected_month_cost)}{over ? ', over budget.' : ', within budget.'}
      </Notice>
    )
  }

  return (
    <form
      className="flex flex-col gap-3 rounded-lg border border-dashed border-tap-line-strong p-4 sm:flex-row sm:items-end sm:justify-between"
      onSubmit={e => { e.preventDefault(); if (Number(value) > 0) save(Number(value)) }}
    >
      <div className="space-y-1">
        <label htmlFor={inputId} className="block text-sm font-semibold text-tap-ink">Monthly budget, in dollars</label>
        <p className="text-sm text-tap-ink-2">A soft limit on API-priced spend. cc-tap warns on Costs when the month is pacing over it.</p>
      </div>
      <div className="flex items-center gap-2">
        <Input id={inputId} type="number" min="1" inputMode="numeric" placeholder="300" value={value} onChange={e => setValue(e.target.value)} className="h-9 w-28" />
        <Button type="submit" size="sm" className="h-9" disabled={saving || !(Number(value) > 0)}>Set budget</Button>
        {budget && <Button type="button" size="sm" variant="ghost" className="h-9" disabled={saving} onClick={() => save(null)}>Remove</Button>}
      </div>
      {error && <p role="alert" className="text-sm text-tap-bad">{error}</p>}
    </form>
  )
}
