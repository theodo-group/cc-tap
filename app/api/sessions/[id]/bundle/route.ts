import { NextResponse } from 'next/server'
import { buildSessionBundle, bundleFilename, encodeBundle } from '@/lib/session-bundle'

export const dynamic = 'force-dynamic'

/** The session as a redacted bundle, a zip: see lib/session-bundle.ts */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const bundle = await buildSessionBundle(id)

  if (!bundle) {
    return NextResponse.json({ error: 'Session not found' }, { status: 404 })
  }

  const body = encodeBundle(bundle)
  return new Response(body as unknown as BodyInit, {
    headers: {
      'Content-Type': 'application/zip',
      'Content-Length': String(body.byteLength),
      'Content-Disposition': `attachment; filename="${bundleFilename(bundle)}"`,
      'Cache-Control': 'no-store',
      'X-CC-Tap-Bundle-Name': bundleFilename(bundle),
      'X-CC-Tap-Redaction': JSON.stringify(bundle.redaction),
      'X-CC-Tap-Bundle-Files': String(bundle.files.length),
    },
  })
}
