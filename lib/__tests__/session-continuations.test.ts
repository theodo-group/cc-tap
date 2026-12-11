import { describe, expect, it } from 'vitest'
import { findContinuations } from '@/lib/session-continuations'

const at = '2026-12-08T21:47:49.297Z'

describe('findContinuations', () => {
  it('links a session that starts at the same moment in the same project to the one that ended first', () => {
    const map = findContinuations([
      { session_id: 'long', project_path: '/p', start_time: at, last_activity: '2026-12-09T09:54:00Z' },
      { session_id: 'short', project_path: '/p', start_time: at, last_activity: '2026-12-08T22:12:00Z' },
    ])
    expect([...map]).toEqual([['long', 'short']])
  })

  it('chains three copies in the order they ended', () => {
    const map = findContinuations([
      { session_id: 'c', project_path: '/p', start_time: at, last_activity: '2026-12-10T00:00:00Z' },
      { session_id: 'a', project_path: '/p', start_time: at, last_activity: '2026-12-08T22:00:00Z' },
      { session_id: 'b', project_path: '/p', start_time: at, last_activity: '2026-12-09T00:00:00Z' },
    ])
    expect(Object.fromEntries(map)).toEqual({ b: 'a', c: 'b' })
  })

  it('leaves sessions alone when the project or the start differs', () => {
    expect(findContinuations([
      { session_id: 'a', project_path: '/p', start_time: at },
      { session_id: 'b', project_path: '/q', start_time: at },
      { session_id: 'c', project_path: '/p', start_time: '2026-12-08T21:47:50.000Z' },
    ]).size).toBe(0)
  })
})
