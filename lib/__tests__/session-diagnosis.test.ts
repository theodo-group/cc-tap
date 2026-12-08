import { describe, it, expect } from 'vitest'
import type { AgentRun, ReplayTurn, TurnUsage } from '@/types/claude'
import { diagnoseSession, type Finding } from '@/lib/session-diagnosis'
import { requestCost } from '@/lib/pricing'

const MODEL = 'claude-opus-5-5'
const START = Date.parse('2026-11-01T10:00:00.000Z')

const usage = (p: Partial<TurnUsage> = {}): TurnUsage => ({
  input_tokens: 0,
  output_tokens: 0,
  cache_creation_input_tokens: 0,
  cache_read_input_tokens: 0,
  ...p,
})

function session() {
  const turns: ReplayTurn[] = []
  let now = START
  const at = () => new Date(now).toISOString()
  const api = {
    turns,
    wait(ms: number) { now += ms; return api },
    assistant(u: Partial<TurnUsage>, p: Partial<ReplayTurn> = {}) {
      now += 10_000
      const model = p.model ?? MODEL
      const full = usage(u)
      turns.push({ uuid: `a${turns.length}`, parentUuid: null, type: 'assistant', timestamp: at(), model, usage: full, estimated_cost: requestCost(model, full), ...p })
      return api
    },
    tool(name: string, content: string, is_error = false, input: Record<string, unknown> = {}) {
      const id = `tool${turns.length}`
      api.assistant({ cache_read_input_tokens: 50_000, output_tokens: 100 }, { tool_calls: [{ id, name, input }] })
      now += 1_000
      turns.push({ uuid: `u${turns.length}`, parentUuid: null, type: 'user', timestamp: at(), tool_results: [{ tool_use_id: id, content, is_error }] })
      return api
    },
    steady(n: number, prompt = 50_000) {
      for (let i = 0; i < n; i++) api.assistant({ cache_read_input_tokens: prompt, cache_creation_input_tokens: 500, output_tokens: 200 })
      return api
    },
  }
  return api.assistant({ cache_creation_input_tokens: 50_000, output_tokens: 200 })
}

const kind = (findings: Finding[], k: Finding['kind']) => findings.filter(f => f.kind === k)

function agent(p: Partial<AgentRun>): AgentRun {
  return {
    id: 'agent-1',
    parent_id: null,
    depth: 1,
    description: 'Explore the parser',
    agent_type: 'Explore',
    prompt: '',
    start: new Date(START).toISOString(),
    end: new Date(START + 60_000).toISOString(),
    duration_ms: 60_000,
    turns: 3,
    usage: usage(),
    estimated_cost: 0,
    outcome: 'completed',
    continued_at: [],
    children_count: 0,
    ...p,
  }
}

describe('diagnoseSession', () => {
  it('finds nothing in a steady session', () => {
    expect(diagnoseSession({ turns: session().steady(20).turns })).toEqual([])
  })

  it('finds nothing in an empty session', () => {
    expect(diagnoseSession({ turns: [] })).toEqual([])
  })
})

describe('cache breaks', () => {
  it('names the turn that rewrote the prompt after a long pause, and what it cost', () => {
    const s = session().steady(10).wait(90 * 60_000)
      .assistant({ cache_creation_input_tokens: 56_000, output_tokens: 200 })
      .steady(5, 56_000)
    const [f] = kind(diagnoseSession({ turns: s.turns }), 'cache-breaks')
    expect(f.title).toContain('1 turn')
    expect(f.detail).toContain('#12')
    expect(f.detail).toContain('pause of 90 min')
    expect(f.links).toEqual([expect.objectContaining({ turn_uuid: s.turns[11].uuid })])
    const extra = Number(f.links[0].label.split('$')[1])
    expect(extra).toBeCloseTo(50_500 * (5 - 0.2) / 1e6, 3)
  })

  it('sums up several breaks by cause instead of a sentence each, and counts the ones it does not link', () => {
    const s = session().steady(3)
    for (let i = 0; i < 6; i++) s.wait((i + 1) * 3_600_000).assistant({ cache_creation_input_tokens: 51_000 + i * 1_000 }).steady(3, 51_000 + i * 1_000)
    s.wait(7 * 24 * 3_600_000).assistant({ cache_creation_input_tokens: 60_000 })
    s.assistant({ cache_creation_input_tokens: 61_000 }, { model: 'claude-sonnet-5-5' })
    const [f] = kind(diagnoseSession({ turns: s.turns }), 'cache-breaks')
    expect(f.title).toContain('8 turns')
    expect(f.detail).toMatch(/^Of the 8, 7 came after a pause long enough for the cache to expire \(the longest 7 days\) and 1 followed a model change\. The largest, #\d+, re-sent [\d.]+K tokens\.$/)
    expect(f.links).toHaveLength(5)
    expect(f.more).toBe(3)
  })

  it('says "all" when every break has the same cause', () => {
    const s = session().steady(3).wait(3 * 3_600_000).assistant({ cache_creation_input_tokens: 52_000 }).steady(3, 52_000)
      .wait(3_600_000).assistant({ cache_creation_input_tokens: 53_000 })
    const [f] = kind(diagnoseSession({ turns: s.turns }), 'cache-breaks')
    expect(f.detail).toMatch(/^All 2 came after a pause long enough for the cache to expire \(the longest 3 h\)\./)
    expect(f.more).toBe(0)
  })

  it('takes the cache lifetime from what the session wrote before calling a pause the cause', () => {
    const writes = (ttl: '5m' | '1h') => ({
      cache_creation_input_tokens: 500,
      cache_creation: { ephemeral_5m_input_tokens: ttl === '5m' ? 500 : 0, ephemeral_1h_input_tokens: ttl === '1h' ? 500 : 0 },
    })
    const after30min = (u: Partial<TurnUsage>) => {
      const s = session()
      for (let i = 0; i < 5; i++) s.assistant({ cache_read_input_tokens: 50_000, output_tokens: 200, ...u })
      s.wait(30 * 60_000).assistant({ cache_creation_input_tokens: 51_000 })
      return kind(diagnoseSession({ turns: s.turns }), 'cache-breaks')[0].detail
    }
    expect(after30min(writes('1h'))).toContain('the start of the prompt changed')
    expect(after30min(writes('5m'))).toContain('pause of 30 min, long enough for the cache to expire')
    expect(after30min({ cache_creation_input_tokens: 500 })).toContain('pause of 30 min, which may have outlasted the cache')
  })

  it('blames a model switch when the model changed', () => {
    const s = session().steady(5).assistant({ cache_creation_input_tokens: 53_000 }, { model: 'claude-sonnet-5-5' })
    const [f] = kind(diagnoseSession({ turns: s.turns }), 'cache-breaks')
    expect(f.detail).toContain('the model changed from Opus 5.5 to Sonnet 5.5')
  })

  it('does not count the rewrite that follows a compaction', () => {
    const s = session().steady(10)
    const turn_index = s.turns.length
    s.assistant({ cache_creation_input_tokens: 40_000 }).steady(3, 40_000)
    const compactions = [{ uuid: 'c', timestamp: s.turns[turn_index].timestamp, trigger: 'auto' as const, pre_tokens: 55_000, turn_index }]
    expect(kind(diagnoseSession({ turns: s.turns, compactions }), 'cache-breaks')).toEqual([])
  })

  it('ignores a prompt too small to matter', () => {
    const s = session().steady(3, 8_000).wait(2 * 3_600_000).assistant({ cache_creation_input_tokens: 9_000 })
    expect(kind(diagnoseSession({ turns: s.turns.slice(1) }), 'cache-breaks')).toEqual([])
  })
})

describe('expensive turns', () => {
  it('names a turn far above the typical one, with what drove its cost', () => {
    const s = session().steady(10).assistant({ cache_read_input_tokens: 55_000, output_tokens: 20_000 }).steady(10)
    const [f] = kind(diagnoseSession({ turns: s.turns }), 'expensive-turns')
    expect(f.detail).toContain('#12 cost')
    expect(f.detail).toContain('20.0K output tokens')
    expect(f.links[0].turn_uuid).toBe(s.turns[11].uuid)
  })

  it('leaves out the opening cache write and the turns a cache break already names', () => {
    const s = session().steady(10).wait(2 * 3_600_000).assistant({ cache_creation_input_tokens: 56_000 }).steady(10, 56_000)
    const findings = diagnoseSession({ turns: s.turns })
    expect(kind(findings, 'cache-breaks')).toHaveLength(1)
    expect(kind(findings, 'expensive-turns')).toEqual([])
  })

  it('still names an expensive turn in a session that never reads the cache', () => {
    const s = session()
    for (let i = 0; i < 10; i++) s.assistant({ input_tokens: 5_000, output_tokens: 200 })
    s.assistant({ input_tokens: 5_000, output_tokens: 30_000 })
    for (let i = 0; i < 5; i++) s.assistant({ input_tokens: 5_000, output_tokens: 200 })
    const [f] = kind(diagnoseSession({ turns: s.turns }), 'expensive-turns')
    expect(f.links[0].turn_uuid).toBe(s.turns[11].uuid)
  })

  it('says nothing about a session too short to have a typical turn', () => {
    const s = session().assistant({ cache_read_input_tokens: 50_000, output_tokens: 30_000 })
    expect(kind(diagnoseSession({ turns: s.turns }), 'expensive-turns')).toEqual([])
  })
})

describe('tool results', () => {
  it('names the results that filled the context, by tool and argument', () => {
    const s = session().tool('Read', 'x'.repeat(120_000), false, { file_path: '/repo/src/big-file.ts' }).tool('Bash', 'ok')
    const [f] = kind(diagnoseSession({ turns: s.turns }), 'large-tool-results')
    expect(f.title).toBe('1 tool result added about 30.0K tokens to the context')
    expect(f.detail).toContain('Read big-file.ts (~30.0K)')
    expect(f.severity).toBe('medium')
    expect(f.links[0].turn_uuid).toBe(s.turns[2].uuid)
  })

  it('reports a run of failed calls with its first error', () => {
    const s = session()
      .tool('Bash', 'Exit code 1\nnpm ERR! missing script: tset', true)
      .tool('Bash', 'Exit code 1', true)
      .tool('Read', 'File does not exist.', true)
      .tool('Bash', 'ok')
    const [f] = kind(diagnoseSession({ turns: s.turns }), 'retry-storm')
    expect(f.title).toBe('3 tool calls failed in a row (Bash ×2, Read)')
    expect(f.detail).toContain('npm ERR! missing script: tset')
    expect(f.links.map(l => l.turn_uuid)).toEqual([s.turns[2].uuid, s.turns[6].uuid])
  })

  it('does not call two failures a storm', () => {
    const s = session().tool('Bash', 'Exit code 1', true).tool('Bash', 'Exit code 1', true).tool('Bash', 'ok')
    expect(kind(diagnoseSession({ turns: s.turns }), 'retry-storm')).toEqual([])
  })
})

describe('failed agents', () => {
  it('lists failed and stopped agents, failures first', () => {
    const agents = [
      agent({ id: 'ok' }),
      agent({ id: 'stopped', outcome: 'killed', description: 'Run the migration' }),
      agent({ id: 'broken', outcome: 'completed', workflow: { id: 'wf-1', state: 'error', error: 'stalled' }, description: 'Review the diff' }),
    ]
    const [f] = diagnoseSession({ turns: [], agents })
    expect(f.kind).toBe('failed-agents')
    expect(f.severity).toBe('high')
    expect(f.title).toBe('1 agent failed and 1 was stopped')
    expect(f.detail).toBe('Review the diff: stalled')
    expect(f.links.map(l => l.agent_id)).toEqual(['broken', 'stopped'])
  })

  it('counts only the agents that did not complete, which the Agents tab cannot contradict', () => {
    const [f] = diagnoseSession({ turns: [], agents: [agent({ id: 'ok' }), agent({ id: 'a', outcome: 'killed' }), agent({ id: 'b', outcome: 'killed' })] })
    expect(f.title).toBe('2 agents were stopped')
  })

  it('says how many agents it does not link', () => {
    const agents = Array.from({ length: 8 }, (_, i) => agent({ id: `x${i}`, outcome: 'failed' }))
    const [f] = diagnoseSession({ turns: [], agents })
    expect(f.title).toBe('8 agents failed')
    expect(f.links).toHaveLength(5)
    expect(f.more).toBe(3)
    expect(f.detail).toContain('The Agents tab lists them all')
  })

  it('says nothing when every agent completed', () => {
    expect(diagnoseSession({ turns: [], agents: [agent({}), agent({ id: 'running', outcome: 'running' })] })).toEqual([])
  })
})

describe('time window', () => {
  it('keeps only what happened inside the window, with whole-session turn numbers', () => {
    const s = session().steady(10).wait(2 * 3_600_000).assistant({ cache_creation_input_tokens: 56_000 }).steady(5, 56_000)
    const breakAt = Date.parse(s.turns[11].timestamp)
    const before = diagnoseSession({ turns: s.turns, window: { from: START, to: breakAt - 1 } })
    expect(kind(before, 'cache-breaks')).toEqual([])
    const after = diagnoseSession({ turns: s.turns, window: { from: breakAt, to: breakAt + 60_000 } })
    expect(kind(after, 'cache-breaks')[0].detail).toContain('#12')
  })
})

describe('ordering', () => {
  it('puts the most severe finding first', () => {
    const s = session().steady(10).tool('Read', 'x'.repeat(48_000))
    const findings = diagnoseSession({ turns: s.turns, agents: [agent({ outcome: 'failed' })] })
    expect(findings.map(f => f.kind)).toEqual(['failed-agents', 'large-tool-results'])
  })
})
