import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-tap-settings-'))
const claudeDir = path.join(root, 'claude')
const projectDir = path.join(root, 'repo')
const managedDir = path.join(root, 'managed')
const previous = process.env.CLAUDE_CONFIG_DIR

function write(file: string, content: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content))
}

let reader: typeof import('@/lib/settings-reader')

beforeAll(async () => {
  write(path.join(claudeDir, 'settings.json'), { model: 'sonnet' })
  write(path.join(claudeDir, 'projects', '-repo', 's.jsonl'), 'x'.repeat(100))
  write(path.join(claudeDir, 'history.jsonl'), 'y'.repeat(10))
  write(path.join(projectDir, '.claude', 'settings.json'), { model: 'opus' })
  write(path.join(projectDir, '.claude', 'settings.local.json'), '{"env": {"KEY": sk-live-abcdef123}}')
  write(path.join(managedDir, 'managed-settings.json'), { permissions: { deny: ['WebFetch'] } })
  write(path.join(managedDir, 'managed-settings.d', '20-b.json'), { model: 'b' })
  write(path.join(managedDir, 'managed-settings.d', '10-a.json'), { model: 'a' })
  write(path.join(claudeDir, '.claude.json'), {
    mcpServers: { docs: { type: 'http', url: 'https://mcp.example.com/v1?token=secret' } },
    projects: {
      [projectDir]: { mcpServers: { db: { command: '/usr/local/bin/pg-mcp', args: ['--password', 'sk-123', 'postgres://u:p@h/db'] } } },
      [path.join(root, 'gone')]: {},
    },
  })
  write(path.join(projectDir, '.mcp.json'), { mcpServers: { gh: { command: 'npx', args: ['-y', '@acme/github-mcp'], env: { TOKEN: 't' } } } })
  process.env.CLAUDE_CONFIG_DIR = claudeDir
  vi.resetModules()
  reader = await import('@/lib/settings-reader')
})

afterAll(() => {
  if (previous === undefined) delete process.env.CLAUDE_CONFIG_DIR
  else process.env.CLAUDE_CONFIG_DIR = previous
  fs.rmSync(root, { recursive: true, force: true })
})

describe('readSettingsLayers', () => {
  it('reads managed files, then local, project and user, and reports a broken file', async () => {
    const layers = await reader.readSettingsLayers({ projectPath: projectDir, managedDir })
    expect(layers.map(l => [l.scope, path.relative(root, l.path)])).toEqual([
      ['managed', 'managed/managed-settings.json'],
      ['managed', 'managed/managed-settings.d/10-a.json'],
      ['managed', 'managed/managed-settings.d/20-b.json'],
      ['local', 'repo/.claude/settings.local.json'],
      ['project', 'repo/.claude/settings.json'],
      ['user', 'claude/settings.json'],
    ])
    const local = layers.find(l => l.scope === 'local')
    expect(local).toMatchObject({ exists: true, settings: {}, error: 'Invalid JSON' })
  })

  it('reads only the user file without a project or managed folder', async () => {
    const layers = await reader.readSettingsLayers({ managedDir: null })
    expect(layers).toEqual([{ scope: 'user', path: path.join(claudeDir, 'settings.json'), exists: true, settings: { model: 'sonnet' } }])
  })
})

describe('a malformed settings file', () => {
  it('reports where the JSON breaks, never the text around it', async () => {
    const file = path.join(root, 'bad-position.json')
    write(file, '{broken')
    write(path.join(root, 'p2', '.claude', 'settings.json'), '{broken')
    const layers = await reader.readSettingsLayers({ projectPath: path.join(root, 'p2'), managedDir: null })
    expect(layers.find(l => l.scope === 'project')?.error).toBe('Invalid JSON at line 1, column 2')
  })
})

describe('managedSettingsDir', () => {
  it('follows the documented path per platform', () => {
    expect(reader.managedSettingsDir('darwin')).toBe('/Library/Application Support/ClaudeCode')
    expect(reader.managedSettingsDir('linux')).toBe('/etc/claude-code')
    expect(reader.managedSettingsDir('win32')).toBe('C:\\Program Files\\ClaudeCode')
  })
})

describe('readMcpServers', () => {
  it('lists user, local and project servers without credentials', async () => {
    const servers = await reader.readMcpServers()
    expect(servers).toEqual([
      { name: 'docs', scope: 'user', transport: 'http', target: 'https://mcp.example.com' },
      { name: 'db', scope: 'local', project: projectDir, transport: 'stdio', target: 'pg-mcp' },
      { name: 'gh', scope: 'project', project: projectDir, transport: 'stdio', target: 'npx @acme/github-mcp' },
    ])
  })
})

describe('describeMcpServers', () => {
  it('shows a package or script name but never a flag value, URL query or token', () => {
    const target = (args: string[]) => reader.describeMcpServers({ s: { command: 'npx', args } }, 'user')[0].target
    expect(target(['-y', '@acme/mcp@1.2.0'])).toBe('npx @acme/mcp@1.2.0')
    expect(target(['--api-key', 'abc123', 'server.py'])).toBe('npx server.py')
    expect(target(['ghp_abcdef'])).toBe('npx')
    expect(target(['postgres://u:p@h/db'])).toBe('npx')
    expect(reader.describeMcpServers({ s: { url: 'not a url' } }, 'user')[0]).toMatchObject({ transport: 'http', target: '' })
    expect(reader.describeMcpServers({ s: { url: 'https://mcp.example.com/api/mcp/s/abc123secret/mcp' } }, 'user')[0].target)
      .toBe('https://mcp.example.com')
    expect(reader.describeMcpServers({ s: 'nope', t: {} }, 'user')).toEqual([{ name: 't', scope: 'user', transport: 'unknown', target: '' }])
  })
})

describe('getClaudeStorage', () => {
  it('sizes each top-level entry and each project', async () => {
    const storage = await reader.getClaudeStorage()
    const byName = Object.fromEntries(storage.entries.map(e => [e.name, e.bytes]))
    expect(byName['projects/']).toBe(100)
    expect(byName['history.jsonl']).toBe(10)
    expect(storage.total_bytes).toBe(storage.entries.reduce((s, e) => s + e.bytes, 0))
    expect(storage.projects).toEqual([{ slug: '-repo', bytes: 100, path: expect.any(String) }])
  })
})
