import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs'
import os from 'os'
import path from 'path'

const previousConfigDir = process.env.CC_LENS_CONFIG_DIR
process.env.CC_LENS_CONFIG_DIR = '/nonexistent-cc-lens-test'

afterAll(() => {
  if (previousConfigDir === undefined) delete process.env.CC_LENS_CONFIG_DIR
  else process.env.CC_LENS_CONFIG_DIR = previousConfigDir
})

import { getPricing } from '@/lib/pricing'
import { FALLBACK_PRICED_MODEL, MODELS, assertSafeOutDir, generate, samplePricingFor } from '../../bin/generate-sample.js'

const MTOK = 1_000_000

describe('demo dataset pricing', () => {
  it.each([...MODELS, FALLBACK_PRICED_MODEL] as string[])('prices %s at the rates lib/pricing.ts uses', (model) => {
    const sample = samplePricingFor(model)
    const real = getPricing(model)
    expect(sample.input).toBeCloseTo(real.input * MTOK)
    expect(sample.output).toBeCloseTo(real.output * MTOK)
    expect(sample.cacheWrite).toBeCloseTo(real.cacheWrite * MTOK)
    expect(sample.cacheRead).toBeCloseTo(real.cacheRead * MTOK)
  })
})

describe('generate output guard', () => {
  const realClaude = path.join(os.homedir(), '.claude')
  let tmp: string
  beforeEach(() => { tmp = mkdtempSync(path.join(os.tmpdir(), 'generate-guard-')) })
  afterEach(() => rmSync(tmp, { recursive: true, force: true }))

  it('refuses the real ~/.claude, even when CLAUDE_CONFIG_DIR points elsewhere', () => {
    expect(() => assertSafeOutDir(realClaude, {})).toThrow(/real Claude Code data/)
    expect(() => assertSafeOutDir(realClaude, { CLAUDE_CONFIG_DIR: path.join(tmp, '.claude') })).toThrow(/real Claude Code data/)
  })

  it('refuses the active CLAUDE_CONFIG_DIR unless cc-tap generated it', () => {
    const active = path.join(tmp, 'work', '.claude')
    mkdirSync(active, { recursive: true })
    expect(() => assertSafeOutDir(active, { CLAUDE_CONFIG_DIR: active })).toThrow(/real Claude Code data/)
    expect(existsSync(active)).toBe(true)

    writeFileSync(path.join(active, '.cc-tap-demo'), '1\n')
    expect(() => assertSafeOutDir(active, { CLAUDE_CONFIG_DIR: active })).not.toThrow()
  })

  it('still requires a dir named .claude', () => {
    expect(() => assertSafeOutDir(path.join(tmp, 'data'), {})).toThrow(/ending in ".claude"/)
    expect(() => assertSafeOutDir(path.join(tmp, '.claude'), {})).not.toThrow()
  })

  it('refuses a non-empty .claude dir it did not write, such as a project\'s', () => {
    const dir = path.join(tmp, 'repo', '.claude')
    mkdirSync(dir, { recursive: true })
    writeFileSync(path.join(dir, 'settings.json'), '{"model":"opus"}')
    expect(() => generate(dir, { days: 2, seed: 1 })).toThrow(/did not write/)
    expect(readFileSync(path.join(dir, 'settings.json'), 'utf8')).toBe('{"model":"opus"}')
  })

  it('regenerates over its own output, including datasets from before the marker', () => {
    const dir = path.join(tmp, '.claude')
    generate(dir, { days: 2, seed: 1 })
    expect(() => generate(dir, { days: 2, seed: 1 })).not.toThrow()
    rmSync(path.join(dir, '.cc-tap-demo'))
    expect(() => generate(dir, { days: 2, seed: 1 })).not.toThrow()
  })
})
