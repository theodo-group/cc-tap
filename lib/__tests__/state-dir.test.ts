import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { existsSync, mkdtempSync, rmSync } from 'fs'
import os from 'os'
import path from 'path'
import { claudeConfigDir, devDemoRoot, stateDir, statePath } from '@/lib/state-dir'
import { claudePath } from '@/lib/claude-reader'
import { setupDemoData } from '@/lib/demo-data'
import { configDir } from '@/lib/config'
import { teamDir } from '@/lib/team-reader'
import { proxyEnv } from '@/lib/proxy-control'
import { demoDirs } from '../../bin/demo-dirs.js'

const ENV_KEYS = ['CC_LENS_DEMO', 'CC_LENS_CONFIG_DIR', 'CC_LENS_TEAM_DIR', 'CLAUDE_CONFIG_DIR'] as const
const realState = path.join(os.homedir(), '.cc-lens')
const cliDemoRoot = path.join(realState, 'demo')

const inside = (p: string, dir: string) => p === dir || p.startsWith(dir + path.sep)
const touchesRealState = (p: string) => inside(p, realState) && !inside(p, cliDemoRoot)

function resolvedPaths(): string[] {
  return [
    stateDir(),
    configDir(),
    teamDir(),
    statePath('inspector.db'),
    statePath('payloads'),
    statePath('proxy.json'),
    statePath('pricing.json'),
    statePath('context.json'),
    proxyEnv(8089).CC_LENS_CONFIG_DIR ?? '',
  ]
}

let saved: Partial<Record<(typeof ENV_KEYS)[number], string>>
let tmp: string

beforeEach(() => {
  saved = Object.fromEntries(ENV_KEYS.map(k => [k, process.env[k]]))
  for (const k of ENV_KEYS) delete process.env[k]
  tmp = mkdtempSync(path.join(os.tmpdir(), 'state-dir-'))
  vi.spyOn(os, 'tmpdir').mockReturnValue(tmp)
})

afterEach(() => {
  vi.restoreAllMocks()
  for (const k of ENV_KEYS) {
    if (saved[k] === undefined) delete process.env[k]
    else process.env[k] = saved[k]
  }
  rmSync(tmp, { recursive: true, force: true })
})

describe('stateDir', () => {
  it('defaults to ~/.cc-lens and honours CC_LENS_CONFIG_DIR', () => {
    expect(stateDir()).toBe(realState)
    process.env.CC_LENS_CONFIG_DIR = '/elsewhere'
    expect(stateDir()).toBe('/elsewhere')
    expect(statePath('inspector.db')).toBe('/elsewhere/inspector.db')
  })

  it('keeps CC_LENS_TEAM_DIR outside demo mode', () => {
    process.env.CC_LENS_TEAM_DIR = '/team-exports'
    expect(teamDir()).toBe('/team-exports')
  })
})

describe('demo mode', () => {
  it('dev demo: every cc-tap path lands in the generated demo dir, whatever the shell exported', () => {
    process.env.CC_LENS_DEMO = '1'
    process.env.CC_LENS_CONFIG_DIR = realState
    process.env.CC_LENS_TEAM_DIR = path.join(realState, 'team')

    setupDemoData()

    const root = devDemoRoot()
    expect(inside(root, tmp)).toBe(true)
    expect(claudePath('projects')).toBe(path.join(root, '.claude', 'projects'))
    for (const p of resolvedPaths()) {
      expect(inside(p, root), p).toBe(true)
      expect(touchesRealState(p), p).toBe(false)
    }
  })

  it('dev demo: reads the demo dataset without relying on process.env changes, which next dev resets', () => {
    process.env.CC_LENS_DEMO = '1'
    process.env.CC_LENS_CONFIG_DIR = realState
    const launchEnv = { ...process.env }

    setupDemoData()
    for (const k of ENV_KEYS) delete process.env[k]
    Object.assign(process.env, launchEnv)

    const root = devDemoRoot()
    expect(claudeConfigDir()).toBe(path.join(root, '.claude'))
    expect(claudePath('projects')).toBe(path.join(root, '.claude', 'projects'))
    expect(existsSync(path.join(root, '.claude', 'projects'))).toBe(true)
    for (const p of resolvedPaths()) {
      expect(inside(p, root), p).toBe(true)
      expect(touchesRealState(p), p).toBe(false)
    }
  })

  it('demo with a caller-provided CLAUDE_CONFIG_DIR and no state dir falls back to the demo root', () => {
    process.env.CC_LENS_DEMO = '1'
    process.env.CLAUDE_CONFIG_DIR = path.join(tmp, 'custom', '.claude')

    setupDemoData()

    for (const p of resolvedPaths()) {
      expect(inside(p, devDemoRoot()), p).toBe(true)
      expect(touchesRealState(p), p).toBe(false)
    }
  })

  it('CLI demo: the dirs cc-tap --demo hands the server keep every path in ~/.cc-lens/demo', () => {
    const dirs = demoDirs({})
    expect(dirs).toEqual({ CLAUDE_CONFIG_DIR: path.join(cliDemoRoot, '.claude'), CC_LENS_CONFIG_DIR: cliDemoRoot })
    Object.assign(process.env, dirs, { CC_LENS_DEMO: '1' })

    setupDemoData()

    for (const p of resolvedPaths()) {
      expect(inside(p, cliDemoRoot), p).toBe(true)
      expect(touchesRealState(p), p).toBe(false)
    }
  })
})
