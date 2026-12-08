import { statePath } from '@/lib/state-dir'

// Vendored defaults, in tokens. Opus, Fable and Mythos run with the 1M window
// almost always; Sonnet and Haiku stay at 200k. A session log never records which
// window was negotiated, so these are the best guess — override a model in
// ~/.cc-lens/context.json for the rare session that ran at another size.
const DEFAULT_CONTEXT_LIMITS: Record<string, number> = {
  'claude-opus':   1_000_000,
  'claude-fable':  1_000_000,
  'claude-mythos': 1_000_000,
  'claude-sonnet':   200_000,
  'claude-haiku':    200_000,
}

export const FALLBACK_CONTEXT_LIMIT = 200_000

export type ContextLimits = Record<string, number>

function matchesLimitKey(model: string, key: string): boolean {
  return model === key || model.startsWith(`${key}-`)
}

export function contextLimit(model: string | undefined, table: ContextLimits): number {
  if (!model) return FALLBACK_CONTEXT_LIMIT
  if (table[model]) return table[model]
  const keys = Object.keys(table).sort((a, b) => b.length - a.length)
  for (const key of keys) {
    if (matchesLimitKey(model, key)) return table[key]
  }
  return FALLBACK_CONTEXT_LIMIT
}

function isValidEntry(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0
}

function loadUserOverrides(): ContextLimits {
  if (typeof window !== 'undefined') return {}
  try {
    // eval keeps fs out of any client bundle that imports this file by accident
    const fs = eval('require')('fs') as typeof import('fs')

    const file = statePath('context.json')
    if (!fs.existsSync(file)) return {}

    const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, unknown>
    const out: ContextLimits = {}
    for (const [model, entry] of Object.entries(raw)) {
      if (isValidEntry(entry)) out[model] = entry
      else console.warn(`[cc-lens] context.json: skipping invalid entry for "${model}"`)
    }
    return out
  } catch (err) {
    console.warn('[cc-lens] failed to load context.json:', (err as Error).message)
    return {}
  }
}

let cached: ContextLimits | null = null
let cachedOverrideModels: string[] = []

export function getContextLimits(): ContextLimits {
  if (cached) return cached
  const overrides = loadUserOverrides()
  cachedOverrideModels = Object.keys(overrides)
  cached = { ...DEFAULT_CONTEXT_LIMITS, ...overrides }
  return cached
}

export function contextLimitOverrideModels(): string[] {
  getContextLimits()
  return cachedOverrideModels
}

export function resetContextLimitsCache(): void { cached = null }

export { DEFAULT_CONTEXT_LIMITS }
