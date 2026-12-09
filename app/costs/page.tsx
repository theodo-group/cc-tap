'use client'

import { useState } from 'react'
import useSWR from 'swr'
import { apiFetch } from '@/lib/base-path'
import { TopBar } from '@/components/layout/top-bar'
import { CostOverTimeChart } from '@/components/costs/cost-over-time-chart'
import { RangeToggle } from '@/components/tap/range-toggle'
import { CostByProjectChart } from '@/components/costs/cost-by-project-chart'
import { ModelTokenTable } from '@/components/costs/model-token-table'
import { CacheEfficiencyPanel } from '@/components/costs/cache-efficiency-panel'
import { BudgetAlertBanner } from '@/components/costs/budget-alert-banner'
import { FallbackPricedModelsAlert } from '@/components/costs/fallback-priced-models-alert'
import { formatSpend, pluralize } from '@/lib/decode'
import { AnimatedNumber } from '@/components/ui/animated-number'
import type { CostAnalytics } from '@/types/claude'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { AlertTriangle, TrendingDown, DollarSign, Banknote } from 'lucide-react'

type CostRange = '30d' | '90d' | 'all'
const RANGE_LABEL: Record<CostRange, string> = { '30d': 'Last 30 days', '90d': 'Last 90 days', all: 'All time' }
const RANGE_OPTIONS = (Object.keys(RANGE_LABEL) as CostRange[]).map(value => ({ value, label: value === 'all' ? 'All time' : `${value.replace('d', '')} days` }))
const REFRESH_MS = 30_000

const fetcher = (url: string) =>
  apiFetch(url).then(r => { if (!r.ok) throw new Error(`API error ${r.status}`); return r.json() })

export default function CostsPage() {
  const [range, setRange] = useState<CostRange>('90d')
  const rangeLabel = RANGE_LABEL[range]
  const { data, error, isLoading } = useSWR<CostAnalytics>(`/api/costs?range=${range}`, fetcher, { refreshInterval: REFRESH_MS })

  return (
    <div className="flex flex-col min-h-screen">
      <TopBar title="Costs" subtitle="Estimated at API list prices" />
      <div className="t-stagger-group p-6 space-y-6">
        <div className="flex justify-end">
          <RangeToggle label="Period" value={range} onChange={setRange} options={RANGE_OPTIONS} />
        </div>

        <BudgetAlertBanner />

        {error && (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>Error loading data: {String(error)}</AlertDescription>
          </Alert>
        )}

        {isLoading && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-28 rounded-xl" />)}
            </div>
            {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-56 rounded-xl" />)}
          </div>
        )}

        {data && (
          <>
            <FallbackPricedModelsAlert models={data.models} />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardDescription className="flex items-center gap-2">
                    <DollarSign className="w-4 h-4" /> Total Cost
                  </CardDescription>
                  <CardTitle className="text-3xl font-bold tabular-nums">
                    <AnimatedNumber value={data.total_cost} format={formatSpend} />
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-muted-foreground">{rangeLabel} spend across all projects</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {data.sessions_estimated === 0
                      ? 'Reported by Claude Code'
                      : `${data.sessions - data.sessions_estimated} of ${data.sessions} ${pluralize(data.sessions, 'session')} reported by Claude Code, ${data.sessions_estimated} estimated from the rate table`}
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardDescription className="flex items-center gap-2">
                    <TrendingDown className="w-4 h-4" /> Cache Savings
                  </CardDescription>
                  <CardTitle className="text-3xl font-bold tabular-nums">
                    <AnimatedNumber value={data.total_savings} format={formatSpend} />
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-muted-foreground">Saved by prompt caching · {rangeLabel.toLowerCase()}</p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardDescription className="flex items-center gap-2">
                    <Banknote className="w-4 h-4" /> Without Cache
                  </CardDescription>
                  <CardTitle className="text-3xl font-bold tabular-nums">
                    <AnimatedNumber value={data.total_cost + data.total_savings} format={formatSpend} />
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-xs text-muted-foreground">What you would have spent · {rangeLabel.toLowerCase()}</p>
                </CardContent>
              </Card>
            </div>

            {data.daily.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>Cost Over Time</CardTitle>
                  <CardDescription>Daily estimated spend · {rangeLabel}</CardDescription>
                </CardHeader>
                <CardContent>
                  <CostOverTimeChart daily={data.daily} />
                </CardContent>
              </Card>
            )}

            {data.by_project.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle>Cost by Project</CardTitle>
                  <CardDescription>Spend breakdown across projects · {rangeLabel}</CardDescription>
                </CardHeader>
                <CardContent>
                  <CostByProjectChart projects={data.by_project} />
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader>
                <CardTitle>Per-Model Token Breakdown</CardTitle>
                <CardDescription>Token usage and cost by model · {rangeLabel}</CardDescription>
              </CardHeader>
              <CardContent>
                <ModelTokenTable models={data.models} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Cache Efficiency</CardTitle>
                <CardDescription>How much caching is saving you · {rangeLabel}</CardDescription>
              </CardHeader>
              <CardContent>
                <CacheEfficiencyPanel models={data.models} totalSavings={data.total_savings} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Pricing Reference</CardTitle>
                <CardDescription>
                  Estimates only — update rates in{' '}
                  <code className="text-xs bg-muted px-1 rounded">lib/pricing.ts</code>
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Model</TableHead>
                      <TableHead className="text-right">Input /MTok</TableHead>
                      <TableHead className="text-right">Output /MTok</TableHead>
                      <TableHead className="text-right">Cache Write 5m /MTok</TableHead>
                      <TableHead className="text-right">Cache Write 1h /MTok</TableHead>
                      <TableHead className="text-right">Cache Read /MTok</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.rates.map(r => (
                      <TableRow key={r.model}>
                        <TableCell className="font-mono text-sm">{r.model}</TableCell>
                        <TableCell className="text-right font-mono text-blue-700 dark:text-[#60a5fa]">${r.input.toFixed(2)}</TableCell>
                        <TableCell className="text-right font-mono text-[#d97706]">${r.output.toFixed(2)}</TableCell>
                        <TableCell className="text-right font-mono text-[#a78bfa]">${r.cacheWrite.toFixed(2)}</TableCell>
                        <TableCell className="text-right font-mono text-[#a78bfa]">${r.cacheWrite1h.toFixed(2)}</TableCell>
                        <TableCell className="text-right font-mono text-[#34d399]">${r.cacheRead.toFixed(2)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </div>
  )
}
