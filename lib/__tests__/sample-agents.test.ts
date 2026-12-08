import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'fs'
import os from 'os'
import path from 'path'
import type { AgentTimeline } from '@/types/claude'

const saved = { claude: process.env.CLAUDE_CONFIG_DIR, state: process.env.CC_LENS_CONFIG_DIR }
const tmp = mkdtempSync(path.join(os.tmpdir(), 'sample-agents-'))
const claudeDir = path.join(tmp, '.claude')
process.env.CC_LENS_CONFIG_DIR = path.join(tmp, 'state')

import { generate, FALLBACK_PRICED_MODEL } from '../../bin/generate-sample.js'
import { findSessionJSONL, getAllParsedSessions, type ParsedSession } from '@/lib/claude-reader'
import { parseAgentTimeline } from '@/lib/agent-timeline'
import { fallbackPricedModels } from '@/lib/pricing'

interface Summary {
  totalSessions: number
  agents: number
  workflows: Array<{ sessionId: string; runId: string; status: 'completed' | 'failed' | 'running' }>
  thinking: string
  tallTurn: string
  fallbackPriced: string
}

let summary: Summary
let sessions: ParsedSession[]
const timelines = new Map<string, AgentTimeline>()

beforeAll(async () => {
  const generated: unknown = generate(claudeDir, { days: 90, seed: 42 })
  summary = generated as Summary
  process.env.CLAUDE_CONFIG_DIR = claudeDir
  sessions = await getAllParsedSessions()
  for (const s of sessions) {
    const jsonl = await findSessionJSONL(s.session_id)
    if (jsonl) timelines.set(s.session_id, await parseAgentTimeline(jsonl, s.session_id))
  }
})

afterAll(() => {
  rmSync(tmp, { recursive: true, force: true })
  if (saved.claude === undefined) delete process.env.CLAUDE_CONFIG_DIR
  else process.env.CLAUDE_CONFIG_DIR = saved.claude
  if (saved.state === undefined) delete process.env.CC_LENS_CONFIG_DIR
  else process.env.CC_LENS_CONFIG_DIR = saved.state
})

describe('demo dataset agents and workflows', () => {
  it('is deterministic for a seed', () => {
    const again = path.join(tmp, 'again', '.claude')
    expect(generate(again, { days: 90, seed: 42 })).toEqual(summary)
  })

  it('flags uses_task_agent exactly on the sessions that have agents on disk', () => {
    expect(sessions).toHaveLength(summary.totalSessions)
    for (const s of sessions) {
      const agents = timelines.get(s.session_id)?.agents ?? []
      expect(s.uses_task_agent, s.session_id).toBe(agents.length > 0)
    }
  })

  it('splices agent turns into the main chain without faking a rewind', () => {
    for (const [id, t] of timelines) expect(t.context_events.filter(e => e.type === 'rewind'), id).toEqual([])
  })

  it('writes sub-agents with nesting, mixed outcomes and a SendMessage continuation', () => {
    const plain = [...timelines.values()].flatMap(t => t.agents).filter(a => !a.workflow)
    expect(plain.length).toBeGreaterThan(20)
    expect(new Set(plain.map(a => a.outcome))).toEqual(new Set(['completed', 'failed', 'killed']))
    const nested = plain.filter(a => a.depth === 2)
    expect(nested.length).toBeGreaterThan(0)
    expect(nested.every(a => a.parent_id !== null)).toBe(true)
    expect(plain.some(a => a.continued_at.length > 0)).toBe(true)
    expect(plain.every(a => a.turns > 0 && a.estimated_cost > 0)).toBe(true)
  })

  it('keeps the work after a continuation inside the agent run, even when a later episode shifts the session', () => {
    const continued = [...timelines.values()].flatMap(t => t.agents).filter(a => a.continued_at.length > 0)
    expect(continued.length).toBeGreaterThan(0)
    for (const a of continued) {
      for (const at of a.continued_at) expect(at < a.end, `${a.id} continued at ${at}, ends ${a.end}`).toBe(true)
    }
  })

  it('writes workflow runs the timeline reads back with phases, states, retries and tool calls', () => {
    expect(summary.workflows.map(w => w.status)).toEqual(['completed', 'failed', 'running'])
    for (const { sessionId, runId, status } of summary.workflows) {
      const run = timelines.get(sessionId)!.workflows.find(w => w.id === runId)!
      expect(run.phases.length).toBeGreaterThanOrEqual(2)
      const rows = timelines.get(sessionId)!.agents.filter(a => a.workflow?.id === runId)
      expect(rows.length).toBeGreaterThanOrEqual(4)
      if (status === 'running') {
        expect(run.has_record).toBe(false)
        expect(run.running_count).toBeGreaterThan(0)
        continue
      }
      expect(run).toMatchObject({ has_record: true, status, resumed: false })
      expect(run.done_count).toBeGreaterThan(0)
      expect(run.total_tool_calls).toBeGreaterThan(0)
      expect(rows.some(a => (a.workflow?.attempt ?? 1) > 1)).toBe(true)
    }
    const failed = summary.workflows.find(w => w.status === 'failed')!
    const failedRun = timelines.get(failed.sessionId)!.workflows[0]
    expect(failedRun).toMatchObject({ blocked_count: 1 })
    expect(failedRun.error_count).toBeGreaterThan(1)
  })

  it('has a fallback-priced session with thinking and a very tall turn', () => {
    const s = sessions.find(x => x.session_id === summary.fallbackPriced)!
    expect(s.has_thinking).toBe(true)
    expect(fallbackPricedModels(s.model_usage).map(m => m.model)).toContain(FALLBACK_PRICED_MODEL)
    expect(summary.tallTurn).toBe(s.session_id)
  })
})
