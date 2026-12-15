import { NextResponse } from 'next/server'
import { getAllParsedSessions } from '@/lib/claude-reader'
import { getClaudeStorage, readAppSettings, readSettingsLayers } from '@/lib/settings-reader'
import { mergeSettingsLayers, settingAt } from '@/lib/effective-settings'
import { forecastRetention } from '@/lib/transcript-retention'
import type { SettingsResponse } from '@/types/claude'

export const dynamic = 'force-dynamic'

export async function GET() {
  const [sessions, layers, storage] = await Promise.all([
    getAllParsedSessions(),
    readSettingsLayers(),
    getClaudeStorage(),
  ])
  const cleanupPeriodDays = settingAt(mergeSettingsLayers(layers), ['cleanupPeriodDays'])?.value
  const body: SettingsResponse = {
    retention: forecastRetention(sessions, cleanupPeriodDays, Date.now()),
    storage,
    app: await readAppSettings(sessions),
  }
  return NextResponse.json(body)
}
