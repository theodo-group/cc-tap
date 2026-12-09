import { describe, it, expect } from 'vitest'
import { deltaTone, NEUTRAL_DELTA_PCT } from '@/lib/delta-tone'

describe('deltaTone', () => {
  it('treats a rise as good by default', () => {
    expect(deltaTone(12)).toBe('good')
    expect(deltaTone(-12)).toBe('bad')
  })

  it('treats a fall in cost as good when lower is better', () => {
    expect(deltaTone(-23.8, 'down')).toBe('good')
    expect(deltaTone(23.8, 'down')).toBe('bad')
  })

  it('stays neutral for metrics with no better direction', () => {
    expect(deltaTone(51.7, 'none')).toBe('neutral')
    expect(deltaTone(-51.7, 'none')).toBe('neutral')
  })

  it('stays neutral for changes too small to mean anything', () => {
    expect(deltaTone(NEUTRAL_DELTA_PCT / 2, 'down')).toBe('neutral')
    expect(deltaTone(-NEUTRAL_DELTA_PCT / 2)).toBe('neutral')
    expect(deltaTone(0, 'up')).toBe('neutral')
  })

  it('stays neutral when there is no previous period to compare with', () => {
    expect(deltaTone(undefined, 'down')).toBe('neutral')
    expect(deltaTone(Number.NaN)).toBe('neutral')
    expect(deltaTone(Number.POSITIVE_INFINITY, 'up')).toBe('neutral')
  })
})
