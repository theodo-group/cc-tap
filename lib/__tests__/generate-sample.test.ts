import { afterAll, describe, expect, it } from 'vitest'

const previousConfigDir = process.env.CC_LENS_CONFIG_DIR
process.env.CC_LENS_CONFIG_DIR = '/nonexistent-cc-lens-test'

afterAll(() => {
  if (previousConfigDir === undefined) delete process.env.CC_LENS_CONFIG_DIR
  else process.env.CC_LENS_CONFIG_DIR = previousConfigDir
})

import { getPricing } from '@/lib/pricing'
import { MODELS, samplePricingFor } from '../../bin/generate-sample.js'

const MTOK = 1_000_000

describe('demo dataset pricing', () => {
  it.each(MODELS as string[])('prices %s at the rates lib/pricing.ts uses', (model) => {
    const sample = samplePricingFor(model)
    const real = getPricing(model)
    expect(sample.input).toBeCloseTo(real.input * MTOK)
    expect(sample.output).toBeCloseTo(real.output * MTOK)
    expect(sample.cacheWrite).toBeCloseTo(real.cacheWrite * MTOK)
    expect(sample.cacheRead).toBeCloseTo(real.cacheRead * MTOK)
  })
})
