import type { UsageResponse } from '@/app/usage/page'

export interface AlertDef {
  id: string
  title: string
  body: string
  urgent?: boolean
}

export const WARN_FRACTION = 0.8
export const URGENT_FRACTION = 0.95
export const PACE_HORIZON_MS = 45 * 60 * 1000

function fmtTime(ms: number): string {
  return new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
}

function capAlert(prefix: string, label: string, fraction: number, instance: string): AlertDef | null {
  const pct = Math.round(fraction * 100)
  if (fraction >= URGENT_FRACTION) {
    return {
      id: `${prefix}-${instance}-u`,
      title: `${label} almost at cap`,
      body: `You've used ${pct}% of your estimated ${label.toLowerCase()} cap.`,
      urgent: true,
    }
  }
  if (fraction >= WARN_FRACTION) {
    return {
      id: `${prefix}-${instance}-w`,
      title: `${label} at ${pct}%`,
      body: `You've used ${pct}% of your estimated ${label.toLowerCase()} cap.`,
    }
  }
  return null
}

function weeklyInstanceKey(resetMs: number | null, nowMs: number): string {
  if (resetMs !== null) return String(resetMs)
  return new Date(nowMs).toISOString().slice(0, 10)
}

export function computeActiveAlerts(data: UsageResponse, nowMs: number): AlertDef[] {
  const out: AlertDef[] = []

  const b = data.fiveHour
  if (b.startMs !== null && b.resetMs !== null) {
    const inst = String(b.resetMs)
    const cap = capAlert('cap5h', '5-hour window', b.fraction, inst)
    if (cap) out.push(cap)
    if (data.pace.capHitMs && data.pace.capHitMs > nowMs && data.pace.capHitMs - nowMs <= PACE_HORIZON_MS) {
      const mins = Math.max(Math.round((data.pace.capHitMs - nowMs) / 60_000), 1)
      out.push({
        id: `pace5h-${inst}`,
        title: 'On pace to hit your 5-hour cap',
        body: `At this rate you'll reach the cap around ${fmtTime(data.pace.capHitMs)} (~${mins} min).`,
        urgent: true,
      })
    }
  }

  const w = data.weekly
  const cap = capAlert('cap7d', 'Weekly window', w.fraction, weeklyInstanceKey(w.resetMs, nowMs))
  if (cap) out.push(cap)

  return out
}
