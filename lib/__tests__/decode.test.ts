import { describe, it, expect } from 'vitest'
import {
  slugToPath,
  pathToSlug,
  projectDisplayName,
  projectShortPath,
  formatTokens,
  formatCost,
  formatSpend,
  formatSpendToCent,
  formatBytes,
  formatDuration,
  formatPct,
  pluralize,
} from '@/lib/decode'

describe('slug helpers', () => {
  it('decodes a slug to a path', () => {
    expect(slugToPath('-Users-foo-bar-myproject')).toBe('/Users/foo/bar/myproject')
  })

  it('encodes a path to a slug', () => {
    expect(pathToSlug('/Users/foo/bar')).toBe('-Users-foo-bar')
  })

  it('round-trips a dashless path through slugToPath', () => {
    expect(slugToPath(pathToSlug('/Users/foo/my.app_v2'))).toBe('/Users/foo/my.app_v2')
  })

  it('derives display names', () => {
    expect(projectDisplayName('/Users/foo/Developer/studio1')).toBe('studio1')
    expect(projectDisplayName('')).toBe('Unknown')
    expect(projectShortPath('/Users/foo/Developer/studio1')).toBe('.../Developer/studio1')
  })
})

describe('formatters', () => {
  it('formats token counts', () => {
    expect(formatTokens(500)).toBe('500')
    expect(formatTokens(1_500)).toBe('1.5K')
    expect(formatTokens(2_500_000)).toBe('2.5M')
    expect(formatTokens(1_200_000_000)).toBe('1.2B')
  })

  it('formats negative token counts with a minus sign at the same scale', () => {
    expect(formatTokens(-500)).toBe('−500')
    expect(formatTokens(-1_500)).toBe('−1.5K')
  })

  it('marks positive token counts with a plus when signed', () => {
    expect(formatTokens(1_500, { signed: true })).toBe('+1.5K')
    expect(formatTokens(-1_500, { signed: true })).toBe('−1.5K')
    expect(formatTokens(0, { signed: true })).toBe('0')
  })

  it('formats costs with precision by magnitude', () => {
    expect(formatCost(0)).toBe('$0.00')
    expect(formatCost(0.0042)).toBe('$0.0042')
    expect(formatCost(0.42)).toBe('$0.420')
    expect(formatCost(12.345)).toBe('$12.35')
  })

  it('formats bytes', () => {
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(2048)).toBe('2.0 KB')
    expect(formatBytes(5 * 1_048_576)).toBe('5.00 MB')
  })

  it('formats durations', () => {
    expect(formatDuration(0.5)).toBe('<1m')
    expect(formatDuration(45)).toBe('45m')
    expect(formatDuration(60)).toBe('1h')
    expect(formatDuration(95)).toBe('1h 35m')
  })

  it('carries rounded minutes into hours', () => {
    expect(formatDuration(0)).toBe('<1m')
    expect(formatDuration(0.99)).toBe('<1m')
    expect(formatDuration(1.4)).toBe('1m')
    expect(formatDuration(59.4)).toBe('59m')
    expect(formatDuration(59.5)).toBe('1h')
    expect(formatDuration(119.6)).toBe('2h')
    expect(formatDuration(42 * 60 + 59.7)).toBe('43h')
    expect(formatDuration(42 * 60 + 59.2)).toBe('42h 59m')
    expect(formatDuration(3 * 24 * 60 + 5)).toBe('72h 5m')
  })

  it('formats percentages', () => {
    expect(formatPct(1, 4)).toBe('25.0%')
    expect(formatPct(1, 0)).toBe('0%')
  })
})

describe('pluralize', () => {
  it('uses the singular only for exactly one', () => {
    expect(pluralize(1, 'session')).toBe('session')
    expect(pluralize(0, 'session')).toBe('sessions')
    expect(pluralize(2, 'session')).toBe('sessions')
    expect(pluralize(1.5, 'day')).toBe('days')
  })

  it('takes an irregular plural', () => {
    expect(pluralize(1, 'entry', 'entries')).toBe('entry')
    expect(pluralize(3, 'entry', 'entries')).toBe('entries')
  })
})

describe('formatSpendToCent', () => {
  it('keeps two decimals at every size', () => {
    expect(formatSpendToCent(105)).toBe('$105.00')
    expect(formatSpendToCent(7650.87)).toBe('$7,650.87')
    expect(formatSpendToCent(0.3)).toBe('$0.30')
    expect(formatSpendToCent(0.004)).toBe('<$0.01')
    expect(formatSpendToCent(0)).toBe('$0.00')
  })
})

describe('formatSpend', () => {
  it('rounds headline amounts to whole dollars with thousands separators', () => {
    expect(formatSpend(7650.87)).toBe('$7,651')
    expect(formatSpend(52_328.84)).toBe('$52,329')
  })

  it('keeps cents below a hundred dollars', () => {
    expect(formatSpend(40.15)).toBe('$40.15')
    expect(formatSpend(0)).toBe('$0.00')
    expect(formatSpend(0.288)).toBe('$0.29')
  })

  it('says less than a cent instead of rounding a real cost to zero', () => {
    expect(formatSpend(0.004)).toBe('<$0.01')
  })
})
