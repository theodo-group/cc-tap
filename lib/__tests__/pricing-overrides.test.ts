import { afterAll, describe, expect, it, vi } from 'vitest'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { SessionMeta } from '@/types/claude'

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-tap-pricing-'))
fs.writeFileSync(path.join(dir, 'pricing.json'), JSON.stringify({
  'claude-opus-4-8': { input: 100, output: 200, cacheWrite: 125, cacheRead: 10 },
}))
const previous = process.env.CC_LENS_CONFIG_DIR

afterAll(() => {
  if (previous === undefined) delete process.env.CC_LENS_CONFIG_DIR
  else process.env.CC_LENS_CONFIG_DIR = previous
  fs.rmSync(dir, { recursive: true, force: true })
})

async function loadPricing() {
  process.env.CC_LENS_CONFIG_DIR = dir
  vi.resetModules()
  return import('@/lib/pricing')
}

describe('pricing.json overrides in server-priced payloads', () => {
  it('reach the rate table', async () => {
    const { rateTable } = await loadPricing()
    expect(rateTable().find(r => r.model === 'claude-opus-4-8')).toMatchObject({ input: 100, cacheRead: 10 })
  })

  it('reach session cache savings and agent cost', async () => {
    const { sessionPrices } = await loadPricing()
    const usage = { inputTokens: 0, outputTokens: 0, cacheReadInputTokens: 1_000_000, cacheCreationInputTokens: 0, costUSD: 0, webSearchRequests: 0 }
    const session = { model_usage: { 'claude-opus-4-8': usage }, agent_model_usage: { 'claude-opus-4-8': usage } } as unknown as SessionMeta
    expect(sessionPrices(session).cache_savings).toBeCloseTo(90)
    expect(sessionPrices(session).agents_cost).toBeCloseTo(10)
  })
})
