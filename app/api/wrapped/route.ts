import { NextResponse } from 'next/server'
import { getAllParsedSessions } from '@/lib/claude-reader'
import { buildWrapped } from '@/lib/wrapped'

export const dynamic = 'force-dynamic'

// Personal year-in-review stats. Aggregates only: nothing here exposes prompts,
// paths beyond a folder name, or anything a screenshot shouldn't contain.

export async function GET(req: Request) {
  const yearParam = Number(new URL(req.url).searchParams.get('year'))
  const year = yearParam >= 2020 && yearParam <= 2100 ? yearParam : new Date().getFullYear()
  return NextResponse.json(buildWrapped(await getAllParsedSessions(), year))
}
