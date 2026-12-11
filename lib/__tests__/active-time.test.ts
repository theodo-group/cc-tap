import { describe, expect, it } from 'vitest'
import { activeMinutes, ACTIVE_GAP_LIMIT_MS } from '@/lib/active-time'

const MIN = 60_000

describe('activeMinutes', () => {
  it('adds up the gaps between activity', () => {
    expect(activeMinutes([0, 2 * MIN, 5 * MIN])).toBe(5)
  })

  it('leaves out a gap longer than the limit, such as a session left open overnight', () => {
    expect(activeMinutes([0, 10 * MIN, 10 * MIN + 12 * 60 * MIN, 10 * MIN + 12 * 60 * MIN + 3 * MIN])).toBe(13)
  })

  it('counts a gap exactly at the limit', () => {
    expect(activeMinutes([0, ACTIVE_GAP_LIMIT_MS])).toBe(ACTIVE_GAP_LIMIT_MS / MIN)
  })

  it('sorts times that arrive out of order, like agent turns appended after the orchestrator', () => {
    expect(activeMinutes([5 * MIN, 0, 2 * MIN])).toBe(5)
  })

  it('is zero for one event or none', () => {
    expect(activeMinutes([42])).toBe(0)
    expect(activeMinutes([])).toBe(0)
  })
})
