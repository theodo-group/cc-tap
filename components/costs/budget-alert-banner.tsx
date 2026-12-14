'use client'

import useSWR from 'swr'
import Link from 'next/link'
import { apiFetch } from '@/lib/base-path'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { formatCost, pluralize } from '@/lib/decode'
import { formatDayLabel } from '@/lib/daily-series'
import { ANOMALY_BASELINE_DAYS, ANOMALY_LOOKBACK_DAYS, ANOMALY_MEDIAN_MULTIPLE } from '@/lib/spend-anomaly'
import type { InsightsResponse } from '@/app/api/insights/route'
import { TrendingUp, Wallet } from 'lucide-react'

const fetcher = (url: string) =>
  apiFetch(url).then(r => { if (!r.ok) throw new Error(`API error ${r.status}`); return r.json() })

export function BudgetAlertBanner() {
  const { data } = useSWR<InsightsResponse>('/api/insights?days=30', fetcher, { refreshInterval: 60_000 })
  if (!data) return null

  const overPace = data.budget && data.budget.projected_month_cost > data.budget.monthly_budget_usd
  const anomalies = data.anomalies
  const worst = [...anomalies].sort((a, b) => b.cost / b.baseline - a.cost / a.baseline)[0]
  if (!overPace && !worst) return null

  return (
    <div className="space-y-3">
      {overPace && data.budget && (
        <Alert className="border-tap-bad/40">
          <Wallet className="h-4 w-4" />
          <AlertTitle>Pacing over budget</AlertTitle>
          <AlertDescription className="text-xs">
            {formatCost(data.budget.month_to_date_cost)} spent of a {formatCost(data.budget.monthly_budget_usd)} monthly budget —
            projected {formatCost(data.budget.projected_month_cost)} by month end.{' '}
            <Link href="/insights" className="underline underline-offset-2 hover:no-underline">See insights</Link>
          </AlertDescription>
        </Alert>
      )}
      {worst && (
        <Alert className="border-tap-warn/40">
          <TrendingUp className="h-4 w-4" />
          <AlertTitle>
            {anomalies.length} of the last {ANOMALY_LOOKBACK_DAYS} days {pluralize(anomalies.length, 'was', 'were')} far above your usual spend
          </AlertTitle>
          <AlertDescription className="text-xs">
            The biggest jump: {formatDayLabel(worst.date)}, {formatCost(worst.cost)} against a {formatCost(worst.baseline)} median day
            ({(worst.cost / worst.baseline).toFixed(1)}×). A day counts when it costs over {ANOMALY_MEDIAN_MULTIPLE}× the median of
            the {ANOMALY_BASELINE_DAYS} days with spend before it; older days are not checked.{' '}
            <Link href="/insights" className="underline underline-offset-2 hover:no-underline">See every day</Link>
          </AlertDescription>
        </Alert>
      )}
    </div>
  )
}
