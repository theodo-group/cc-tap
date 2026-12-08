import { afterEach, describe, expect, it } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { generate } from '../../bin/generate-sample.js'

const opts = { days: 2, seed: 1 }
let root: string

afterEach(() => fs.rmSync(root, { recursive: true, force: true }))

function claudeDir(): string {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-tap-sample-'))
  return path.join(root, '.claude')
}

describe('generate-sample', () => {
  it('writes into a new dir, then regenerates over its own output', () => {
    const dir = claudeDir()
    generate(dir, opts)
    expect(fs.existsSync(path.join(dir, 'stats-cache.json'))).toBe(true)
    expect(() => generate(dir, opts)).not.toThrow()
  })

  it('refuses to wipe a .claude dir it did not write', () => {
    const dir = claudeDir()
    fs.mkdirSync(dir)
    fs.writeFileSync(path.join(dir, 'settings.json'), '{"model":"opus"}')
    expect(() => generate(dir, opts)).toThrow(/did not write/)
    expect(fs.readFileSync(path.join(dir, 'settings.json'), 'utf8')).toBe('{"model":"opus"}')
  })

  it('still regenerates a dataset written before the marker existed', () => {
    const dir = claudeDir()
    generate(dir, opts)
    fs.rmSync(path.join(dir, '.cc-lens-sample'))
    expect(() => generate(dir, opts)).not.toThrow()
  })

  it('refuses a dir not named .claude', () => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-tap-sample-'))
    expect(() => generate(root, opts)).toThrow(/ending in ".claude"/)
  })
})
