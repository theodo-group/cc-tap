import fs from 'fs/promises'
import path from 'path'
import os from 'os'

export type UsagePlan = 'pro' | 'max5x' | 'max20x' | 'custom'

export interface CcLensConfig {
  monthly_budget_usd?: number

  usage_plan?: UsagePlan
  usage_cap_5h_usd?: number
  usage_cap_7d_usd?: number
  usage_weekly_reset_iso?: string
}

const USAGE_PLANS: ReadonlySet<string> = new Set(['pro', 'max5x', 'max20x', 'custom'])

const UTC_ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/

export function isCanonicalUtcIso(value: unknown): value is string {
  if (typeof value !== 'string' || !UTC_ISO_RE.test(value)) return false
  const d = new Date(value)
  return !isNaN(d.getTime()) && d.toISOString() === value
}

export function configDir(): string {
  return process.env.CC_LENS_CONFIG_DIR ?? path.join(os.homedir(), '.cc-lens')
}

function configFile(): string {
  return path.join(configDir(), 'config.json')
}

export async function readConfig(): Promise<CcLensConfig> {
  try {
    const raw = JSON.parse(await fs.readFile(configFile(), 'utf-8')) as Record<string, unknown>
    const out: CcLensConfig = {}
    if (typeof raw.monthly_budget_usd === 'number' && raw.monthly_budget_usd > 0) {
      out.monthly_budget_usd = raw.monthly_budget_usd
    }
    if (typeof raw.usage_plan === 'string' && USAGE_PLANS.has(raw.usage_plan)) {
      out.usage_plan = raw.usage_plan as UsagePlan
    }
    if (typeof raw.usage_cap_5h_usd === 'number' && raw.usage_cap_5h_usd > 0) {
      out.usage_cap_5h_usd = raw.usage_cap_5h_usd
    }
    if (typeof raw.usage_cap_7d_usd === 'number' && raw.usage_cap_7d_usd > 0) {
      out.usage_cap_7d_usd = raw.usage_cap_7d_usd
    }
    if (isCanonicalUtcIso(raw.usage_weekly_reset_iso)) {
      out.usage_weekly_reset_iso = raw.usage_weekly_reset_iso
    }
    return out
  } catch {
    return {}
  }
}

export async function updateConfig(updates: Partial<Record<keyof CcLensConfig, unknown>>): Promise<CcLensConfig> {
  let existing: Record<string, unknown> = {}
  try {
    existing = JSON.parse(await fs.readFile(configFile(), 'utf-8')) as Record<string, unknown>
  } catch {}

  if ('monthly_budget_usd' in updates) {
    const v = updates.monthly_budget_usd
    if (typeof v === 'number' && v > 0) existing.monthly_budget_usd = v
    else delete existing.monthly_budget_usd
  }
  if ('usage_plan' in updates) {
    const v = updates.usage_plan
    if (typeof v === 'string' && USAGE_PLANS.has(v)) existing.usage_plan = v
    else delete existing.usage_plan
  }
  if ('usage_cap_5h_usd' in updates) {
    const v = updates.usage_cap_5h_usd
    if (typeof v === 'number' && v > 0) existing.usage_cap_5h_usd = v
    else delete existing.usage_cap_5h_usd
  }
  if ('usage_cap_7d_usd' in updates) {
    const v = updates.usage_cap_7d_usd
    if (typeof v === 'number' && v > 0) existing.usage_cap_7d_usd = v
    else delete existing.usage_cap_7d_usd
  }
  if ('usage_weekly_reset_iso' in updates) {
    const v = updates.usage_weekly_reset_iso
    if (isCanonicalUtcIso(v)) existing.usage_weekly_reset_iso = v
    else delete existing.usage_weekly_reset_iso
  }
  await fs.mkdir(configDir(), { recursive: true })
  const file = configFile()
  const tmp = `${file}.tmp`
  await fs.writeFile(tmp, JSON.stringify(existing, null, 2) + '\n', 'utf-8')
  await fs.rename(tmp, file)
  return readConfig()
}
