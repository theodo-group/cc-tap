import { NextResponse, type NextRequest } from 'next/server'
import { listProjectSlugs, resolveProjectPath } from '@/lib/claude-reader'
import { readSettingsLayers } from '@/lib/settings-reader'
import { mergeSettingsLayers } from '@/lib/effective-settings'
import { maskSecrets, maskSettingValue } from '@/lib/mask-secrets'
import type { EffectiveSettingsResponse } from '@/types/claude'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get('project')
  if (slug && !(await listProjectSlugs()).includes(slug)) {
    return NextResponse.json({ error: `Unknown project "${slug}"` }, { status: 404 })
  }
  const projectPath = slug ? await resolveProjectPath(slug) : undefined
  const layers = await readSettingsLayers({ projectPath })

  const body: EffectiveSettingsResponse = {
    ...(slug && projectPath ? { project: { slug, path: projectPath } } : {}),
    layers: layers.map(l => ({ ...l, settings: maskSecrets(l.settings) })),
    effective: mergeSettingsLayers(layers).map(e => ({
      ...e,
      value: maskSettingValue(e.path, e.value),
      overridden: e.overridden.map(o => ({ ...o, value: maskSettingValue(e.path, o.value) })),
    })),
  }
  return NextResponse.json(body)
}
