import fs from 'fs/promises'
import path from 'path'
import { claudeGlobalConfigPath, claudePath, resolveProjectPath, listProjectSlugs, mapPool } from '@/lib/claude-reader'
import { dirSize, entrySize } from '@/lib/dir-size'
import { readConfig } from '@/lib/config'
import { claudeConfigDir, stateDir, statePath } from '@/lib/state-dir'
import { teamDir } from '@/lib/team-reader'
import { reconcileProxyStatus } from '@/lib/proxy-control'
import { parseAllowedHosts } from '@/lib/request-guard'
import { fallbackPricedModels, pricingOverrideModels } from '@/lib/pricing'
import { contextLimitOverrideModels } from '@/lib/context-limits'
import type {
  AppSettings,
  ClaudeStorage,
  FallbackPricedModel,
  McpScope,
  McpServerInfo,
  McpTransport,
  SessionMeta,
  SettingsLayer,
  SettingsScope,
} from '@/types/claude'

const DEFAULT_UPSTREAM = 'https://api.anthropic.com'
const DEFAULT_RETENTION_DAYS = 30
const DEFAULT_RETENTION_BYTES = 1024 * 1024 * 1024
const TOP_PROJECTS = 8

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

async function readJsonObject(file: string): Promise<{ exists: boolean; value: Record<string, unknown>; error?: string }> {
  let raw: string
  try {
    raw = await fs.readFile(file, 'utf-8')
  } catch {
    return { exists: false, value: {} }
  }
  try {
    const parsed: unknown = JSON.parse(raw)
    if (isPlainObject(parsed)) return { exists: true, value: parsed }
    return { exists: true, value: {}, error: 'Not a JSON object' }
  } catch (e) {
    return { exists: true, value: {}, error: jsonErrorLocation(e) }
  }
}

function jsonErrorLocation(error: unknown): string {
  const message = error instanceof Error ? error.message : ''
  const lineColumn = message.match(/line (\d+) column (\d+)/)
  if (lineColumn) return `Invalid JSON at line ${lineColumn[1]}, column ${lineColumn[2]}`
  const position = message.match(/position (\d+)/)
  return position ? `Invalid JSON at character ${position[1]}` : 'Invalid JSON'
}

async function readLayer(scope: SettingsScope, file: string): Promise<SettingsLayer> {
  const { exists, value, error } = await readJsonObject(file)
  return { scope, path: file, exists, settings: value, ...(error ? { error } : {}) }
}

/** https://code.claude.com/docs/en/managed-settings.md */
export function managedSettingsDir(platform: NodeJS.Platform = process.platform): string {
  if (platform === 'darwin') return '/Library/Application Support/ClaudeCode'
  if (platform === 'win32') return 'C:\\Program Files\\ClaudeCode'
  return '/etc/claude-code'
}

async function readManagedLayers(dir: string): Promise<SettingsLayer[]> {
  const dropInDir = path.join(dir, 'managed-settings.d')
  let dropIns: string[] = []
  try {
    dropIns = (await fs.readdir(dropInDir)).filter(f => f.endsWith('.json')).sort()
  } catch {}
  return Promise.all([
    readLayer('managed', path.join(dir, 'managed-settings.json')),
    ...dropIns.map(f => readLayer('managed', path.join(dropInDir, f))),
  ])
}

/** Every settings file Claude Code reads for a project, lowest precedence last */
export async function readSettingsLayers(options: { projectPath?: string; managedDir?: string | null } = {}): Promise<SettingsLayer[]> {
  const managedDir = options.managedDir === undefined
    ? (process.env.CC_LENS_DEMO ? null : managedSettingsDir())
    : options.managedDir
  const [managed, user, project, local] = await Promise.all([
    managedDir ? readManagedLayers(managedDir) : Promise.resolve([]),
    readLayer('user', claudePath('settings.json')),
    options.projectPath ? readLayer('project', path.join(options.projectPath, '.claude', 'settings.json')) : null,
    options.projectPath ? readLayer('local', path.join(options.projectPath, '.claude', 'settings.local.json')) : null,
  ])
  return [...managed, ...(local ? [local] : []), ...(project ? [project] : []), user]
}

async function looseFileBytes(dir: string): Promise<number> {
  let dirents: import('fs').Dirent[] = []
  try {
    dirents = await fs.readdir(dir, { withFileTypes: true })
  } catch {}
  const sizes = await Promise.all(dirents.filter(d => !d.isDirectory()).map(d => entrySize(path.join(dir, d.name), false)))
  return sizes.reduce((a, b) => a + b, 0)
}

export async function getClaudeStorage(): Promise<ClaudeStorage> {
  const root = claudePath()
  let dirents: import('fs').Dirent[] = []
  try {
    dirents = await fs.readdir(root, { withFileTypes: true })
  } catch {}
  const slugs = await listProjectSlugs()
  const sized = await mapPool(slugs, 8, async slug => ({ slug, bytes: await dirSize(claudePath('projects', slug)) }))
  const projectsBytes = sized.reduce((sum, p) => sum + p.bytes, await looseFileBytes(claudePath('projects')))

  const entries = await Promise.all(
    dirents.map(async d => ({
      name: d.isDirectory() ? `${d.name}/` : d.name,
      bytes: d.isDirectory() && d.name === 'projects' ? projectsBytes : await entrySize(path.join(root, d.name), d.isDirectory()),
    })),
  )
  entries.sort((a, b) => b.bytes - a.bytes)

  const top = sized.sort((a, b) => b.bytes - a.bytes).slice(0, TOP_PROJECTS)
  const projects = await Promise.all(top.map(async p => ({ ...p, path: await resolveProjectPath(p.slug) })))

  return { total_bytes: entries.reduce((sum, e) => sum + e.bytes, 0), entries, projects }
}

function transportOf(cfg: Record<string, unknown>): McpTransport {
  if (cfg.type === 'http' || cfg.type === 'sse' || cfg.type === 'stdio') return cfg.type
  if (typeof cfg.url === 'string') return 'http'
  if (typeof cfg.command === 'string') return 'stdio'
  return 'unknown'
}

const PACKAGE_OR_FILE = /^(@[\w.-]+\/)?[\w.-]+(@[\w.^~-]+)?$/
const TOKEN_PREFIX = /^(sk|ghp|gho|github_pat|xox[abp])[-_]/i
const BOOLEAN_FLAGS = new Set(['-y', '--yes'])

function firstPositionalArg(args: string[]): string | undefined {
  return args.find((arg, i) => {
    const previous = args[i - 1]
    const isFlagValue = previous !== undefined && previous.startsWith('-') && !previous.includes('=') && !BOOLEAN_FLAGS.has(previous)
    return !arg.startsWith('-') && !isFlagValue && PACKAGE_OR_FILE.test(arg) && !TOKEN_PREFIX.test(arg) && arg.length <= 80
  })
}

function targetOf(cfg: Record<string, unknown>): string {
  if (typeof cfg.url === 'string') {
    try {
      return new URL(cfg.url).origin
    } catch {
      return ''
    }
  }
  if (typeof cfg.command !== 'string') return ''
  const args = Array.isArray(cfg.args) ? cfg.args.filter((a): a is string => typeof a === 'string') : []
  return [path.basename(cfg.command), firstPositionalArg(args)].filter(Boolean).join(' ')
}

/** What a server runs or calls: a URL's origin, or a command with at most one package or script name; never env, headers or other arguments */
export function describeMcpServers(servers: unknown, scope: McpScope, project?: string): McpServerInfo[] {
  if (!isPlainObject(servers)) return []
  return Object.entries(servers)
    .filter((entry): entry is [string, Record<string, unknown>] => isPlainObject(entry[1]))
    .map(([name, cfg]) => ({
      name,
      scope,
      ...(project ? { project } : {}),
      transport: transportOf(cfg),
      target: targetOf(cfg),
    }))
}

export async function readMcpServers(): Promise<McpServerInfo[]> {
  const { value: global } = await readJsonObject(claudeGlobalConfigPath())
  const projects = isPlainObject(global.projects) ? global.projects : {}
  const projectFiles = await mapPool(Object.keys(projects), 16, async projectPath => {
    const { value } = await readJsonObject(path.join(projectPath, '.mcp.json'))
    return describeMcpServers(value.mcpServers, 'project', projectPath)
  })
  return [
    ...describeMcpServers(global.mcpServers, 'user'),
    ...Object.entries(projects).flatMap(([projectPath, cfg]) =>
      isPlainObject(cfg) ? describeMcpServers(cfg.mcpServers, 'local', projectPath) : [],
    ),
    ...projectFiles.flat(),
  ]
}

async function captureBytes(): Promise<number> {
  const db = await Promise.all(['inspector.db', 'inspector.db-wal', 'inspector.db-shm'].map(f => entrySize(statePath(f), false)))
  return db.reduce((a, b) => a + b, await dirSize(statePath('payloads')))
}

async function teamFileCount(dir: string): Promise<number> {
  try {
    return (await fs.readdir(dir)).filter(f => f.endsWith('.json')).length
  } catch {
    return 0
  }
}

function positiveNumber(value: string | undefined, fallback: number): number {
  const n = Number(value)
  return value && Number.isFinite(n) && n > 0 ? n : fallback
}

function fallbackPricedAcross(sessions: SessionMeta[]): FallbackPricedModel[] {
  const byModel = new Map<string, FallbackPricedModel>()
  for (const s of sessions) {
    for (const f of [...fallbackPricedModels(s.model_usage), ...fallbackPricedModels(s.agent_model_usage)]) {
      byModel.set(f.model, f)
    }
  }
  return [...byModel.values()].sort((a, b) => a.model.localeCompare(b.model))
}

export async function readAppSettings(sessions: SessionMeta[]): Promise<AppSettings> {
  const env = process.env
  const [config, storedBytes, team] = await Promise.all([
    readConfig(),
    captureBytes(),
    teamFileCount(teamDir()),
  ])
  const proxy = reconcileProxyStatus()
  return {
    ...(env.CC_TAP_VERSION ? { version: env.CC_TAP_VERSION } : {}),
    claude_dir: claudePath(),
    claude_dir_source: env.CC_LENS_DEMO ? 'demo' : claudeConfigDir() ? 'env' : 'default',
    state_dir: stateDir(),
    state_dir_from_env: Boolean(env.CC_LENS_CONFIG_DIR),
    ...(env.CC_TAP_BIND_HOST ? { bind_host: env.CC_TAP_BIND_HOST } : {}),
    allowed_hosts: parseAllowedHosts(env.CC_LENS_ALLOWED_HOSTS),
    ...(config.monthly_budget_usd ? { monthly_budget_usd: config.monthly_budget_usd } : {}),
    ...(config.usage_plan ? { usage_plan: config.usage_plan } : {}),
    pricing_overrides: pricingOverrideModels(),
    context_overrides: contextLimitOverrideModels(),
    fallback_priced: fallbackPricedAcross(sessions),
    capture: {
      running: proxy.running,
      ...(proxy.port ? { port: proxy.port } : {}),
      upstream: env.CC_LENS_UPSTREAM || DEFAULT_UPSTREAM,
      retention_days: positiveNumber(env.CC_LENS_RETENTION_DAYS, DEFAULT_RETENTION_DAYS),
      retention_bytes: positiveNumber(env.CC_LENS_RETENTION_BYTES, DEFAULT_RETENTION_BYTES),
      stored_bytes: storedBytes,
    },
    team: {
      dir: teamDir(),
      files: team,
      token_set: Boolean(env.CC_LENS_TEAM_TOKEN),
    },
  }
}
