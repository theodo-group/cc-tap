import fs from 'fs'
import os from 'os'
import path from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { readAccountInfo } from '@/lib/claude-reader'

describe('readAccountInfo (the plan behind the usage gauge)', () => {
  const saved = { HOME: process.env.HOME, CLAUDE_CONFIG_DIR: process.env.CLAUDE_CONFIG_DIR }
  let home = ''
  let configDir = ''

  function writeAccount(dir: string, organizationType: string) {
    fs.writeFileSync(path.join(dir, '.claude.json'), JSON.stringify({ oauthAccount: { organizationType } }))
  }

  beforeEach(() => {
    home = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-tap-home-'))
    configDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-tap-config-'))
    process.env.HOME = home
    delete process.env.CLAUDE_CONFIG_DIR
  })

  afterEach(() => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key]
      else process.env[key] = value
    }
    fs.rmSync(home, { recursive: true, force: true })
    fs.rmSync(configDir, { recursive: true, force: true })
  })

  it('reads ~/.claude.json when CLAUDE_CONFIG_DIR is unset', async () => {
    writeAccount(home, 'claude_pro')
    expect((await readAccountInfo()).organizationType).toBe('claude_pro')
  })

  it('reads $CLAUDE_CONFIG_DIR/.claude.json when it is set, as Claude Code does', async () => {
    writeAccount(home, 'claude_pro')
    writeAccount(configDir, 'max20x')
    process.env.CLAUDE_CONFIG_DIR = configDir
    expect((await readAccountInfo()).organizationType).toBe('max20x')
  })

  it('never falls back to ~/.claude.json once CLAUDE_CONFIG_DIR is set', async () => {
    writeAccount(home, 'claude_pro')
    process.env.CLAUDE_CONFIG_DIR = configDir
    expect(await readAccountInfo()).toEqual({})
  })
})
