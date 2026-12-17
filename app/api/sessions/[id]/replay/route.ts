import { NextResponse } from 'next/server'
import { findSessionJSONL } from '@/lib/claude-reader'
import { cachedReplay, replayEtag } from '@/lib/replay-cache'

export const dynamic = 'force-dynamic'

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const jsonlPath = await findSessionJSONL(id)

  if (!jsonlPath) {
    return NextResponse.json({ error: 'Session JSONL not found' }, { status: 404 })
  }

  const etag = await replayEtag(jsonlPath)
  if (req.headers.get('if-none-match') === etag) {
    return new Response(null, { status: 304, headers: { ETag: etag, 'Cache-Control': 'no-cache' } })
  }

  const entry = await cachedReplay(jsonlPath, id)
  return new Response(entry.json as unknown as BodyInit, {
    headers: {
      'Content-Type': 'application/json',
      ETag: entry.etag,
      // Hold the body, but ask before using it: a live session grows under us
      'Cache-Control': 'no-cache',
    },
  })
}
