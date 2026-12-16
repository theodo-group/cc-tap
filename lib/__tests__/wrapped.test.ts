import { describe, it, expect } from 'vitest'
import { RANKS, buildWrapped, longestStreak, rankForScore, rankTitle, shareCaption, wrappedSeason, wrappedCopy, type WrappedSession } from '@/lib/wrapped'

function session(overrides: Partial<WrappedSession> = {}): WrappedSession {
  return {
    project_path: '/Users/alice/proj',
    start_time: '2026-03-02T10:00:00.000Z',
    user_message_count: 10,
    assistant_message_count: 12,
    tool_counts: {},
    input_tokens: 1000,
    output_tokens: 500,
    message_hours: [],
    user_message_timestamps: [],
    uses_task_agent: false,
    uses_mcp: false,
    ...overrides,
  }
}

function usage(inputTokens: number) {
  return { inputTokens, outputTokens: 0, cacheReadInputTokens: 0, cacheCreationInputTokens: 0, costUSD: 0, webSearchRequests: 0 }
}

function run(n: number, from: string, overrides: Partial<WrappedSession> = {}): WrappedSession[] {
  const t0 = new Date(`${from}T10:00:00.000Z`).getTime()
  return Array.from({ length: n }, (_, i) =>
    session({ start_time: new Date(t0 + i * 86_400_000).toISOString(), ...overrides }))
}

describe('longestStreak', () => {
  it('counts consecutive days and ignores duplicates', () => {
    expect(longestStreak(['2026-01-01', '2026-01-02', '2026-01-02', '2026-01-03', '2026-01-10'])).toBe(3)
  })
  it('is 0 for no days', () => {
    expect(longestStreak([])).toBe(0)
  })
})

describe('buildWrapped', () => {
  it('keeps only the sessions of the requested year', () => {
    const d = buildWrapped([session(), session({ start_time: '2025-12-31T23:00:00.000Z' })], 2026)
    expect(d.sessions).toBe(1)
    expect(d.messages).toBe(22)
  })

  it('returns an empty year without dividing by zero', () => {
    const d = buildWrapped([], 2026)
    expect(d.sessions).toBe(0)
    expect(d.cache_hit_rate).toBe(0)
    expect(d.busiest_hour).toBeNull()
    expect(d.top_projects).toEqual([])
    expect(d.archetype.id).toBe('pair-programmer')
    expect(() => wrappedCopy(d)).not.toThrow()
  })

  it('totals every kind of token and keeps the breakdown', () => {
    const d = buildWrapped([session({
      input_tokens: 100, output_tokens: 50, cache_read_input_tokens: 800, cache_creation_input_tokens: 50,
    })], 2026)
    expect(d.total_tokens).toBe(1000)
    expect(d.cache_read_tokens).toBe(800)
    expect(d.cache_write_tokens).toBe(50)
    expect(d.cache_hit_rate).toBeCloseTo(800 / 900)
  })

  it('ranks projects and tools with their share', () => {
    const d = buildWrapped([
      session({ project_path: '/w/alpha', tool_counts: { Read: 6, Bash: 2 } }),
      session({ project_path: '/w/alpha', tool_counts: { Read: 2 } }),
      session({ project_path: '/w/beta' }),
    ], 2026)
    expect(d.top_projects[0]).toMatchObject({ name: 'alpha', sessions: 2 })
    expect(d.top_projects[0].share).toBeCloseTo(2 / 3)
    expect(d.project_count).toBe(2)
    expect(d.top_tools[0]).toMatchObject({ name: 'Read', calls: 8 })
    expect(d.tool_calls).toBe(10)
    expect(d.tool_mix.explore).toBeCloseTo(0.8)
    expect(d.tool_mix.shell).toBeCloseTo(0.2)
  })

  it('finds the busiest hour and the night share', () => {
    const d = buildWrapped([session({ message_hours: [23, 23, 23, 1, 14] })], 2026)
    expect(d.busiest_hour).toBe(23)
    expect(d.night_share).toBeCloseTo(0.8)
  })

  it('counts active hour slots, the busiest day and weekend activity from timestamps', () => {
    const at = (day: string, hour: number) => new Date(`${day}T${String(hour).padStart(2, '0')}:15:00`).toISOString()
    const d = buildWrapped([session({
      user_message_timestamps: [
        at('2026-03-07', 12), at('2026-03-07', 12), at('2026-03-07', 13),
        at('2026-03-09', 12),
      ],
    })], 2026)
    expect(d.active_hours).toBe(3)
    expect(d.busiest_day).toEqual({ date: '2026-03-07', messages: 3 })
    expect(d.weekend_share).toBeCloseTo(0.75)
    expect(d.weekdays).toEqual([1, 0, 0, 0, 0, 3, 0])
  })

  it('keeps the session with the most messages as the marathon', () => {
    const d = buildWrapped([
      session({ user_message_count: 5, assistant_message_count: 5 }),
      session({ project_path: '/w/big', user_message_count: 200, assistant_message_count: 300, start_time: '2026-05-04T08:00:00.000Z' }),
    ], 2026)
    expect(d.biggest_session).toEqual({ messages: 500, project: 'big', date: '2026-05-04' })
  })

  it('totals sub-agents and the sessions that used them', () => {
    const d = buildWrapped([session({ agent_count: 4 }), session({ uses_task_agent: true }), session()], 2026)
    expect(d.agents).toEqual({ count: 4, sessions: 2 })
  })
})

describe('archetype', () => {
  it('names a night owl from late messages', () => {
    const d = buildWrapped([session({ message_hours: [23, 0, 1, 2, 15] })], 2026)
    expect(d.archetype.id).toBe('night-owl')
  })

  it('names an orchestrator from heavy delegation', () => {
    const d = buildWrapped(run(4, '2026-02-02', { agent_count: 6 }), 2026)
    expect(d.archetype.id).toBe('orchestrator')
  })

  it('names a marathoner from a long streak', () => {
    const d = buildWrapped(run(30, '2026-02-02'), 2026)
    expect(d.longest_streak_days).toBe(30)
    expect(d.archetype.id).toBe('marathoner')
  })

  it('names a shell whisperer from a shell-heavy toolbox', () => {
    const d = buildWrapped([session({ tool_counts: { Bash: 90, Read: 10 } })], 2026)
    expect(d.archetype.id).toBe('shell-whisperer')
  })

  it('names a spellcaster from skill calls per session', () => {
    const d = buildWrapped(run(10, '2026-03-02', { skill_counts: { 'plugin:review': 3 } }), 2026)
    expect(d.archetype.id).toBe('spellcaster')
  })

  it('names a plugger from sessions that use MCP', () => {
    const d = buildWrapped(run(10, '2026-03-02', { uses_mcp: true }), 2026)
    expect(d.archetype.id).toBe('plugger')
  })

  it('names a deep diver from compacted sessions', () => {
    const d = buildWrapped(run(10, '2026-03-02', { has_compaction: true }), 2026)
    expect(d.archetype.id).toBe('deep-diver')
  })

  it('waits for ten sessions before naming a per-session habit', () => {
    const d = buildWrapped(run(9, '2026-03-02', { uses_mcp: true, has_compaction: true, skill_counts: { commit: 3 } }), 2026)
    expect(d.archetype.id).toBe('pair-programmer')
  })

  it('names a collector from a wide range of tools', () => {
    const tool_counts = Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`Tool${i}`, 1]))
    const d = buildWrapped([session({ tool_counts })], 2026)
    expect(d.archetype.id).toBe('collector')
  })

  it('names a sommelier from three models sharing the spend', () => {
    const d = buildWrapped([session({ model_usage: {
      'claude-opus-4-8': usage(1_000_000), 'claude-sonnet-4-6': usage(1_500_000), 'claude-haiku-4-5': usage(4_000_000),
    } })], 2026)
    expect(d.models[0].share).toBeLessThan(0.6)
    expect(d.archetype.id).toBe('sommelier')
  })

  it('names a purist from one model taking the spend, once there are enough sessions', () => {
    const oneModelTwoProjects = (n: number) => run(n, '2026-02-02', { model_usage: { 'claude-opus-4-8': usage(1_000_000) } })
      .map((s, i) => ({ ...s, project_path: `/Users/alice/proj${i % 2}` }))
    expect(buildWrapped(oneModelTwoProjects(20), 2026).archetype.id).toBe('purist')
    expect(buildWrapped(oneModelTwoProjects(19), 2026).archetype.id).toBe('pair-programmer')
  })

  const daysOfMessages = (perDay: number[]) => run(perDay.length, '2026-03-02').map((s, i) => ({
    ...s, user_message_timestamps: Array.from({ length: perDay[i] }, () => s.start_time),
  }))

  it('names a binger when one day dwarfs an ordinary one', () => {
    const d = buildWrapped(daysOfMessages([40, ...Array.from({ length: 19 }, () => 1)]), 2026)
    expect(d.archetype.id).toBe('binger')
  })

  it('does not name a binger from a nearly flat year', () => {
    const d = buildWrapped(daysOfMessages([12, 10, 10, 10, 10, 10, 10, 10, 9, 9]), 2026)
    expect(d.archetype.id).toBe('pair-programmer')
  })

  it('names a nine-to-fiver from weekday office hours', () => {
    const d = buildWrapped([session({ message_hours: [9, 10, 14, 17], user_message_timestamps: ['2026-03-02T10:00:00.000Z'] })], 2026)
    expect(d.archetype.id).toBe('nine-to-fiver')
  })

  it('falls back to the pair programmer when nothing stands out', () => {
    const d = buildWrapped([session({ tool_counts: { Bash: 3, Read: 3, Edit: 2, TodoWrite: 4 }, message_hours: [10, 11, 15] })], 2026)
    expect(d.archetype.id).toBe('pair-programmer')
  })

  it('caps a runaway count so it cannot outscore a strong habit', () => {
    const tool_counts = Object.fromEntries(Array.from({ length: 150 }, (_, i) => [`Tool${i}`, 1]))
    const d = buildWrapped([session({ message_hours: [23, 23, 10, 10], tool_counts })], 2026)
    expect(d.archetype.id).toBe('night-owl')
  })

  it('keeps the shell whisperer for a year that is almost all shell', () => {
    const d = buildWrapped([session({ tool_counts: { Bash: 80, Read: 20 } })], 2026)
    expect(d.archetype.id).toBe('pair-programmer')
  })

  it('picks the trait furthest above its own bar', () => {
    const d = buildWrapped([session({ message_hours: [23, 23], tool_counts: { Bash: 10 } })], 2026)
    expect(d.archetype.id).toBe('night-owl')
  })
})

describe('season', () => {
  it('promotes the year from December to mid-January', () => {
    expect(wrappedSeason(new Date(2026, 10, 30))).toBeNull()
    expect(wrappedSeason(new Date(2026, 11, 1))).toBe(2026)
    expect(wrappedSeason(new Date(2026, 11, 31))).toBe(2026)
    expect(wrappedSeason(new Date(2027, 0, 15))).toBe(2026)
    expect(wrappedSeason(new Date(2027, 0, 16))).toBeNull()
  })
})

describe('mastery', () => {
  it('never grades below E, even an empty year', () => {
    const m = buildWrapped([], 2026).mastery
    expect(m.rank).toBe('E')
    expect(m.score).toBe(0)
    expect(m.axes).toHaveLength(5)
  })

  it('ranks skills under their short name', () => {
    const d = buildWrapped(run(2, '2026-03-02', { skill_counts: { 'plugin:review': 3, commit: 1 } }), 2026)
    expect(d.top_skill).toEqual({ name: 'review', calls: 6 })
    expect(d.top_skills.map(s => s.name)).toEqual(['review', 'commit'])
    expect(d.top_skills[0].share).toBeCloseTo(0.75)
    expect(d.skill_variety).toBe(2)
    expect(wrappedCopy(d).skills).toBeTruthy()
  })

  it('puts SS and SSS above S, and G only at a perfect score', () => {
    expect([0, 14, 15, 30, 84, 85, 91, 92, 96, 97, 99, 100].map(rankForScore))
      .toEqual(['E', 'E', 'E', 'D', 'A', 'S', 'S', 'SS', 'SS', 'SSS', 'SSS', 'G'])
  })

  it('starts the reveal at F, a rank no score is awarded', () => {
    expect(RANKS).toEqual(['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS', 'G'])
    expect(rankTitle('F')).toBe('Hello, World')
    expect(rankTitle('E')).toBe('Tourist')
    expect([-5, 0].map(rankForScore)).toEqual(['E', 'E'])
  })

  it('keeps every axis within 0..1', () => {
    const d = buildWrapped(run(300, '2026-01-01', {
      agent_count: 50, uses_mcp: true, skill_counts: { commit: 9 }, tool_counts: { Bash: 5, Read: 5 },
      input_tokens: 10, cache_read_input_tokens: 100_000,
    }), 2026)
    for (const axis of d.mastery.axes) {
      expect(axis.value).toBeGreaterThanOrEqual(0)
      expect(axis.value).toBeLessThanOrEqual(1)
    }
  })

  it('ranks a heavy, regular, delegating year above a handful of sessions', () => {
    const light = buildWrapped(run(3, '2026-02-02'), 2026).mastery
    const heavy = buildWrapped(run(300, '2026-01-01', {
      agent_count: 5, uses_mcp: true, skill_counts: { commit: 1 },
      tool_counts: Object.fromEntries(Array.from({ length: 25 }, (_, i) => [`Tool${i}`, 2])),
      input_tokens: 10, cache_read_input_tokens: 100_000,
    }), 2026).mastery
    expect(heavy.score).toBeGreaterThan(light.score)
    expect(['S', 'SS', 'SSS', 'G']).toContain(heavy.rank)
    expect(light.rank).toBe('E')
  })
})

describe('copy', () => {
  it('gives every slide a line', () => {
    const d = buildWrapped(run(40, '2026-02-02', {
      tool_counts: { Read: 50, Edit: 10 }, message_hours: [10, 11], agent_count: 2, output_tokens: 400_000,
    }), 2026)
    for (const line of Object.values(wrappedCopy(d))) expect(line.length).toBeGreaterThan(10)
  })

  it('is stable for the same year', () => {
    const d = buildWrapped(run(400, '2026-01-01').slice(0, 300), 2026)
    expect(wrappedCopy(d)).toEqual(wrappedCopy(d))
  })

  it('scales the volume line with the number of sessions', () => {
    const quiet = wrappedCopy(buildWrapped(run(3, '2026-02-02'), 2026)).volume
    const loud = wrappedCopy(buildWrapped(run(320, '2026-01-01'), 2026)).volume
    expect(quiet).not.toBe(loud)
  })

  it('writes a caption that carries the command to run', () => {
    const caption = shareCaption(buildWrapped(run(12, '2026-02-02'), 2026))
    expect(caption).toContain('npx cc-tap wrapped')
    expect(caption).toContain('12 sessions')
  })
})
