'use client'

import { useMemo, useState } from 'react'
import type { CostAnalytics, ModelCostBreakdown, RateRow } from '@/types/claude'
import type { InsightsResponse } from '@/app/api/insights/route'
import { Skeleton } from '@/components/ui/skeleton'
import { formatTokens, pathToSlug } from '@/lib/decode'
import { foldTail, withUnlistedRemainder, groupScratchProjects } from '@/lib/fold-tail'
import { fillDailyGaps } from '@/lib/daily-series'
import { DailyBars } from './daily-bars'
import { BarList, Hero, LoadError, Notice, Section, TapLink, TapPage } from './primitives'
import { RangeToggle } from './range-toggle'
import { dayWindowHref, money, percent, useApi } from './data'

type Range = '30d' | '90d' | 'all'
const RANGE_LABEL: Record<Range, string> = { '30d': 'last 30 days', '90d': 'last 90 days', all: 'all time' }
const INSIGHT_DAYS: Partial<Record<Range, number>> = { '30d': 30, '90d': 90 }
const MODEL_ROWS = 4
const PROJECT_ROWS = 6

function modelName(id: string): string {
  return id.replace(/^claude-/, '').replace(/-(\d+)-(\d+)$/, ' $1.$2').replace(/-(\d+)$/, ' $1').replace(/^\w/, c => c.toUpperCase())
}

type TokenKind = 'input' | 'output' | 'cache write' | 'cache read'

function tokenCostSplit(models: ModelCostBreakdown[], rates: RateRow[]): Array<{ kind: TokenKind; tokens: number; cost: number }> {
  const rateOf = new Map(rates.map(r => [r.model, r]))
  const rows: Record<TokenKind, { tokens: number; cost: number }> = {
    input: { tokens: 0, cost: 0 }, output: { tokens: 0, cost: 0 }, 'cache write': { tokens: 0, cost: 0 }, 'cache read': { tokens: 0, cost: 0 },
  }
  for (const m of models) {
    const r = rateOf.get(m.priced_as ?? m.model)
    const add = (kind: TokenKind, tokens: number, perMillion: number | undefined) => {
      rows[kind].tokens += tokens
      rows[kind].cost += (tokens / 1e6) * (perMillion ?? 0)
    }
    add('input', m.input_tokens, r?.input)
    add('output', m.output_tokens, r?.output)
    add('cache write', m.cache_write_tokens, r?.cacheWrite)
    add('cache read', m.cache_read_tokens, r?.cacheRead)
  }
  return (Object.keys(rows) as TokenKind[]).map(kind => ({ kind, ...rows[kind] }))
}

export function CostsLab() {
  const [range, setRange] = useState<Range>('30d')
  const costs = useApi<CostAnalytics>(`/api/costs?range=${range}`)
  const insightDays = INSIGHT_DAYS[range]
  const insights = useApi<InsightsResponse>(insightDays ? `/api/insights?days=${insightDays}` : null)
  const data = costs.data

  const view = useMemo(() => {
    if (!data) return null
    const models = foldTail(data.models.map(m => ({ key: m.model, label: modelName(m.model), value: m.estimated_cost })), MODEL_ROWS)
    const projects = withUnlistedRemainder(
      foldTail(
        groupScratchProjects(data.by_project.map(p => ({ key: p.slug, label: p.display_name, value: p.estimated_cost }))),
        PROJECT_ROWS,
      ),
      data.total_cost,
      'Projects beyond the 20 biggest',
    )
    const split = tokenCostSplit(data.models, data.rates)
    const splitTokens = split.reduce((s, r) => s + r.tokens, 0)
    const splitCost = split.reduce((s, r) => s + r.cost, 0)
    const usedModels = new Set(data.models.map(m => m.priced_as ?? m.model))
    return {
      models,
      projects,
      split: split.map(r => ({ ...r, tokenShare: splitTokens ? r.tokens / splitTokens : 0, costShare: splitCost ? r.cost / splitCost : 0 })),
      topModel: models[0],
      topModelShare: models[0] && data.total_cost > 0 ? models[0].value / data.total_cost : 0,
      rates: data.rates.filter(r => usedModels.has(r.model)),
      daily: fillDailyGaps(data.daily.map(d => ({ date: d.date, value: d.total })), date => ({ date, value: 0 })),
    }
  }, [data])

  const marks = new Map((insights.data?.anomalies ?? []).map(a => [a.date, `${(a.cost / a.baseline).toFixed(0)}×`]))
  const cacheRead = view?.split.find(r => r.kind === 'cache read')
  const cacheWrite = view?.split.find(r => r.kind === 'cache write')

  return (
    <TapPage
      kicker="Costs"
      title="Where the money went"
      lede={data
        ? <>Estimated at API list prices. {(data.sessions - data.sessions_estimated).toLocaleString('en-US')} of {data.sessions.toLocaleString('en-US')} sessions use the cost Claude Code reported; {data.sessions_estimated.toLocaleString('en-US')} are priced from the rate table.</>
        : 'Estimated at API list prices.'}
      actions={<RangeToggle label="Period" value={range} onChange={setRange} options={[{ value: '30d', label: '30 days' }, { value: '90d', label: '90 days' }, { value: 'all', label: 'All' }]} />}
    >
      {costs.error && !data && <LoadError what="costs" error={costs.error} />}
      {!data || !view ? <Skeleton className="h-36 w-80" /> : (
        <Hero
          label={`Estimated spend, ${RANGE_LABEL[range]}`}
          value={money(data.total_cost)}
          punch={view.topModel ? <>{view.topModel.label} is {percent(view.topModelShare)} of it</> : undefined}
        >
          <p className="text-sm text-tap-ink-2">Caching kept it {money(data.total_savings)} lower than the same tokens uncached.</p>
        </Hero>
      )}

      <div className="grid gap-10 md:grid-cols-2">
        <Section kicker="By model" title="Which models">
          {view ? <BarList rows={view.models} format={money} caption="Estimated spend by model" /> : <Skeleton className="h-40" />}
        </Section>
        <Section kicker="By project" title="Which projects" aside={<TapLink href="/projects">All projects</TapLink>}>
          {view ? (
            <BarList
              caption="Estimated spend by project"
              format={money}
              rows={view.projects.map(p => ({
                ...p,
                note: p.folded ? `${p.folded} folders` : undefined,
                href: p.key.startsWith('__') ? undefined : `/projects/${encodeURIComponent(pathToSlug(p.key))}`,
              }))}
            />
          ) : <Skeleton className="h-40" />}
        </Section>
      </div>

      <Section kicker="Over time" title="Day by day">
        {view ? (
          <DailyBars
            days={view.daily}
            marks={marks}
            hrefFor={dayWindowHref}
            format={money}
            unitPrefix="$"
            caption={`Estimated spend per day, ${RANGE_LABEL[range]}; orange bars are days far above the usual daily spend`}
          />
        ) : <Skeleton className="h-56" />}
      </Section>

      <Section kicker="Tokens" title="What each kind of token cost">
        {view && cacheRead && cacheWrite ? (
          <>
            <p className="max-w-2xl text-sm text-tap-ink-2">
              Cache reads are {percent(cacheRead.tokenShare)} of tokens but {percent(cacheRead.costShare)} of the list-price cost. Cache writes are{' '}
              {percent(cacheWrite.tokenShare, 1)} of tokens and {percent(cacheWrite.costShare)} of the cost, so long-lived cache prefixes matter more than token counts suggest.
            </p>
            <table className="w-full max-w-3xl text-sm">
              <caption className="sr-only">Share of tokens and of list-price cost by token kind</caption>
              <thead>
                <tr className="border-b border-tap-line text-left text-xs text-tap-ink-2">
                  <th scope="col" className="py-2 font-medium">Kind</th>
                  <th scope="col" className="py-2 font-medium">Share of tokens</th>
                  <th scope="col" className="py-2 font-medium">Share of cost</th>
                  <th scope="col" className="py-2 text-right font-medium">Tokens</th>
                </tr>
              </thead>
              <tbody>
                {view.split.map(r => (
                  <tr key={r.kind} className="border-b border-tap-line last:border-b-0">
                    <th scope="row" className="py-2.5 pr-3 text-left font-medium capitalize text-tap-ink">{r.kind}</th>
                    <td className="py-2.5 pr-4"><ShareBar share={r.tokenShare} tone="ink" /></td>
                    <td className="py-2.5 pr-4"><ShareBar share={r.costShare} tone="accent" /></td>
                    <td className="py-2.5 text-right text-tap-ink-2 [font-variant-numeric:tabular-nums]">{formatTokens(r.tokens)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-xs text-tap-ink-2">Shares use list prices and the 5-minute cache-write rate, so they will not add up exactly to the reported totals above.</p>
          </>
        ) : <Skeleton className="h-40" />}
      </Section>

      {view && view.rates.length > 0 && (
        <details className="border-t border-tap-line pt-6">
          <summary className="text-sm font-semibold text-tap-ink transition-colors hover:text-tap-accent">Rates used for the {view.rates.length} models in this period</summary>
          <table className="mt-3 w-full text-sm">
            <caption className="sr-only">Dollars per million tokens</caption>
            <thead>
              <tr className="border-b border-tap-line text-left text-xs text-tap-ink-2">
                <th scope="col" className="py-2 font-medium">Model</th>
                {['Input', 'Output', 'Cache write 5m', 'Cache write 1h', 'Cache read'].map(h => <th key={h} scope="col" className="py-2 text-right font-medium">{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {view.rates.map(r => (
                <tr key={r.model} className="border-b border-tap-line last:border-b-0 text-tap-ink [font-variant-numeric:tabular-nums]">
                  <th scope="row" className="py-2 text-left font-medium">{modelName(r.model)}</th>
                  {[r.input, r.output, r.cacheWrite, r.cacheWrite1h, r.cacheRead].map((v, i) => <td key={i} className="py-2 text-right">${v.toFixed(2)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-tap-ink-2">Dollars per million tokens, from lib/pricing.ts and any ~/.cc-lens/pricing.json overrides.</p>
        </details>
      )}

      {range === 'all' && (
        <Notice tone="info" title="Unusual days are not marked for all time">
          Spend anomalies are computed over 30 or 90 days.
        </Notice>
      )}
    </TapPage>
  )
}

function ShareBar({ share, tone }: { share: number; tone: 'ink' | 'accent' }) {
  return (
    <div className="flex items-center gap-2">
      <div className="h-2 w-full max-w-48 overflow-hidden rounded-full bg-tap-sunken">
        <div className={tone === 'accent' ? 'h-full rounded-full bg-tap-series-1' : 'h-full rounded-full bg-tap-ink-3'} style={{ width: `${Math.max(share * 100, 0.75)}%` }} />
      </div>
      <span className="w-12 text-right text-tap-ink [font-variant-numeric:tabular-nums]">{percent(share, share < 0.1 ? 1 : 0)}</span>
    </div>
  )
}
