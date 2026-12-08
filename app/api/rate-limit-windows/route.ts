import { NextResponse } from 'next/server'
import { getAllSessionRecords } from '@/lib/claude-reader'
import type { RateLimitWindow } from '@/types/claude'

export const dynamic = 'force-dynamic'

const FIVE_HOURS_MS = 5 * 60 * 60 * 1000

export async function GET() {
  const records = await getAllSessionRecords()
  const byReset = new Map<number, { firstHitAt: number; sessions: Set<string> }>()

  for (const r of records) {
    for (const hit of r.rate_limit_hits) {
      const w = byReset.get(hit.resetsAtMs) ?? { firstHitAt: hit.atMs, sessions: new Set<string>() }
      w.firstHitAt = Math.min(w.firstHitAt, hit.atMs)
      w.sessions.add(r.session.session_id)
      byReset.set(hit.resetsAtMs, w)
    }
  }

  const windows: RateLimitWindow[] = [...byReset.entries()]
    .map(([reset, w]) => ({ reset, inferred_start: reset - FIVE_HOURS_MS, first_hit_at: w.firstHitAt, sessions: w.sessions.size }))
    .sort((a, b) => b.reset - a.reset)

  return NextResponse.json({ windows })
}
