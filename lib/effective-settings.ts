import type { EffectiveSetting, SettingsLayer, SettingsScope } from '@/types/claude'

export const SCOPE_PRECEDENCE: readonly SettingsScope[] = ['managed', 'local', 'project', 'user']

interface Leaf {
  path: string[]
  value: unknown
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function leaves(value: Record<string, unknown>, prefix: string[] = []): Leaf[] {
  return Object.entries(value).flatMap(([key, v]) => {
    const path = [...prefix, key]
    if (isPlainObject(v)) return leaves(v, path)
    if (Array.isArray(v) && v.length === 0) return []
    return [{ path, value: v }]
  })
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

function union(lists: unknown[][]): unknown[] {
  const seen = new Set<string>()
  const out: unknown[] = []
  for (const item of lists.flat()) {
    const key = JSON.stringify(item)
    if (seen.has(key)) continue
    seen.add(key)
    out.push(item)
  }
  return out
}

/**
 * Settings as Claude Code applies them: objects merge key by key, lists from every
 * scope combine without duplicates, and any other value comes from the highest scope.
 * Layers of one scope apply in order, so a later file wins.
 */
export function mergeSettingsLayers(layers: SettingsLayer[]): EffectiveSetting[] {
  const ordered = [...layers].reverse().sort(
    (a, b) => SCOPE_PRECEDENCE.indexOf(a.scope) - SCOPE_PRECEDENCE.indexOf(b.scope),
  )
  const byPath = new Map<string, { path: string[]; values: { scope: SettingsScope; value: unknown }[] }>()
  for (const layer of ordered) {
    for (const leaf of leaves(layer.settings)) {
      const key = JSON.stringify(leaf.path)
      const entry = byPath.get(key) ?? { path: leaf.path, values: [] }
      entry.values.push({ scope: layer.scope, value: leaf.value })
      byPath.set(key, entry)
    }
  }

  return [...byPath.values()]
    .map(({ path, values }) => {
      if (values.every(v => Array.isArray(v.value))) {
        return {
          path,
          value: union(values.map(v => v.value as unknown[])),
          scopes: values.map(v => v.scope),
          overridden: [],
        }
      }
      const [winner, ...rest] = values
      return {
        path,
        value: winner.value,
        scopes: [winner.scope],
        overridden: rest.filter(v => !same(v.value, winner.value)),
      }
    })
    .sort((a, b) => a.path.join('.').localeCompare(b.path.join('.')))
}

export function settingAt(effective: EffectiveSetting[], path: string[]): EffectiveSetting | undefined {
  return effective.find(e => same(e.path, path))
}

function settingsUnder(effective: EffectiveSetting[], prefix: string[]): EffectiveSetting[] {
  return effective.filter(e => e.path.length > prefix.length && same(e.path.slice(0, prefix.length), prefix))
}

export interface SettingFact {
  id: string
  label: string
  value: string
  detail?: string
  scopes: SettingsScope[]
  href?: string
}

function count(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

function listLength(effective: EffectiveSetting[], path: string[]): number {
  const value = settingAt(effective, path)?.value
  return Array.isArray(value) ? value.length : 0
}

function hookCommandCount(matchers: unknown): number {
  if (!Array.isArray(matchers)) return 0
  return matchers.reduce<number>(
    (sum, m) => sum + (isPlainObject(m) && Array.isArray(m.hooks) ? m.hooks.length : 0),
    0,
  )
}

function scopesOf(settings: (EffectiveSetting | undefined)[]): SettingsScope[] {
  const scopes = new Set(settings.flatMap(s => s?.scopes ?? []))
  return SCOPE_PRECEDENCE.filter(s => scopes.has(s))
}

export function summarizeSettings(effective: EffectiveSetting[]): SettingFact[] {
  const model = settingAt(effective, ['model'])
  const thinking = settingAt(effective, ['alwaysThinkingEnabled'])
  const autoCompact = settingAt(effective, ['autoCompactEnabled'])
  const mode = settingAt(effective, ['permissions', 'defaultMode'])
  const permissionLists = ['allow', 'ask', 'deny'].map(k => settingAt(effective, ['permissions', k]))
  const hooks = settingsUnder(effective, ['hooks'])
  const statusLine = settingsUnder(effective, ['statusLine'])
  const outputStyle = settingAt(effective, ['outputStyle'])
  const env = settingsUnder(effective, ['env'])
  const plugins = settingsUnder(effective, ['enabledPlugins'])
  const enabledPlugins = plugins.filter(p => p.value === true)

  const hookCommands = hooks.reduce((sum, h) => sum + hookCommandCount(h.value), 0)
  const rules = (['allow', 'ask', 'deny'] as const)
    .map(list => `${listLength(effective, ['permissions', list])} ${list}`)
    .join(' · ')

  return [
    {
      id: 'model',
      label: 'Model',
      value: typeof model?.value === 'string' ? model.value : 'Default',
      detail: model ? 'Sessions start on this model unless /model or --model changes it' : 'Claude Code picks the model for your plan',
      scopes: scopesOf([model]),
    },
    {
      id: 'thinking',
      label: 'Extended thinking',
      value: thinking?.value === true ? 'Always on' : thinking?.value === false ? 'Off' : 'Default',
      detail: 'More reasoning tokens per response when on',
      scopes: scopesOf([thinking]),
    },
    {
      id: 'auto-compact',
      label: 'Auto-compact',
      value: autoCompact?.value === false ? 'Off' : 'On',
      detail: autoCompact?.value === false
        ? 'A session stops when its context is full, until you run /compact'
        : 'Claude Code summarises the conversation when the context fills up',
      scopes: scopesOf([autoCompact]),
    },
    {
      id: 'permissions',
      label: 'Permission mode',
      value: typeof mode?.value === 'string' ? mode.value : 'default',
      detail: `Rules: ${rules}`,
      scopes: scopesOf([mode, ...permissionLists]),
    },
    {
      id: 'hooks',
      label: 'Hooks',
      value: hookCommands === 0 ? 'None' : count(hookCommands, 'command'),
      detail: hooks.length === 0 ? 'Nothing runs around tool calls' : `On ${hooks.map(h => h.path.at(-1)).join(', ')}`,
      scopes: scopesOf(hooks),
      href: '/workspace',
    },
    {
      id: 'plugins',
      label: 'Plugins',
      value: enabledPlugins.length === 0 ? 'None' : `${enabledPlugins.length} enabled`,
      detail: plugins.length > enabledPlugins.length ? `${plugins.length - enabledPlugins.length} disabled` : undefined,
      scopes: scopesOf(plugins),
      href: '/workspace',
    },
    {
      id: 'output-style',
      label: 'Output style',
      value: typeof outputStyle?.value === 'string' ? outputStyle.value : 'Default',
      scopes: scopesOf([outputStyle]),
    },
    {
      id: 'status-line',
      label: 'Status line',
      value: statusLine.length > 0 ? 'Custom' : 'Default',
      scopes: scopesOf(statusLine),
    },
    {
      id: 'env',
      label: 'Environment',
      value: env.length === 0 ? 'None' : count(env.length, 'variable'),
      detail: env.length > 0 ? env.map(e => e.path.at(-1)).join(', ') : undefined,
      scopes: scopesOf(env),
    },
  ]
}
