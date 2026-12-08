import type { AgentRun, CompactionEvent, ReplayTurn, TurnUsage, WorkflowRun } from '@/types/claude'
import { estimateCostFromUsage } from '@/lib/pricing'
import { formatCost, formatTokens } from '@/lib/decode'
import { modelLabel } from '@/lib/model-label'
import { inWindow, intersectsWindow, type TimeWindow } from '@/lib/time-window'

// Session diagnosis: each detector reads one session and names the turns that
// explain a bad one. Thresholds are deliberately high. A finding on every
// session teaches the reader to skip the list.

export type FindingKind = 'failed-agents' | 'retry-storm' | 'cache-breaks' | 'expensive-turns' | 'large-tool-results'
export type FindingSeverity = 'high' | 'medium' | 'info'

/** Where a finding points: a turn of the Replay, an agent or a Workflow run */
export interface FindingLink {
  label: string
  turn_uuid?: string
  agent_id?: string
  workflow_id?: string
}

export interface Finding {
  id: string
  kind: FindingKind
  severity: FindingSeverity
  title: string
  detail: string
  links: FindingLink[]
  /** How many more turns, agents or runs the finding counts than it links */
  more?: number
}

export interface DiagnosisInput {
  /** The whole session: turn numbers and tool names are taken on the full list */
  turns: readonly ReplayTurn[]
  compactions?: readonly CompactionEvent[]
  agents?: readonly AgentRun[]
  workflows?: readonly WorkflowRun[]
  /** Only turns, agents and runs inside the window are diagnosed */
  window?: TimeWindow | null
}

/** A session shorter than this has no typical turn to compare against */
const MIN_TURNS_FOR_COST = 5
const EXPENSIVE_SHARE = 0.05
const EXPENSIVE_OVER_MEDIAN = 3
const EXPENSIVE_MIN_USD = 0.05
/** Tool results are sized at 4 characters per token; the transcript has no count */
const CHARS_PER_TOKEN = 4
const LARGE_RESULT_TOKENS = 10_000
const RETRY_STORM_LENGTH = 3
/** A prompt smaller than this is cheap to rewrite, cached or not */
const CACHE_BREAK_MIN_PROMPT = 20_000
const CACHE_BREAK_MISSED_SHARE = 0.5
/** The shortest cache lifetime; a shorter pause cannot have expired it */
const CACHE_TTL_MS = 5 * 60_000
const MAX_LINKS = 5

interface AssistantTurn {
  turn: ReplayTurn
  /** Position in the full turn list */
  index: number
  /** 1-based count among assistant turns, the number the Replay prints */
  ordinal: number
  time: number
  cost: number
}

function assistantTurns(turns: readonly ReplayTurn[]): AssistantTurn[] {
  const out: AssistantTurn[] = []
  let ordinal = 0
  turns.forEach((turn, index) => {
    if (turn.type !== 'assistant') return
    ordinal++
    out.push({ turn, index, ordinal, time: new Date(turn.timestamp).getTime(), cost: turn.estimated_cost ?? 0 })
  })
  return out
}

function promptTokens(u: TurnUsage): number {
  return (u.input_tokens ?? 0) + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0)
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`
}

function clip(s: string, max: number): string {
  const line = s.replace(/\s+/g, ' ').trim()
  return line.length > max ? `${line.slice(0, max - 1)}…` : line
}

function bySeverity(share: number, high: number, medium: number): FindingSeverity {
  return share >= high ? 'high' : share >= medium ? 'medium' : 'info'
}

// ─── Expensive turns ─────────────────────────────────────────────────────────

/** The part of a turn's usage that cost the most, in words */
function mainCostDriver(model: string, u: TurnUsage): string {
  const zero: TurnUsage = { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }
  const parts: Array<[number, string]> = [
    [estimateCostFromUsage(model, { ...zero, cache_creation_input_tokens: u.cache_creation_input_tokens, cache_creation: u.cache_creation }),
      `${formatTokens(u.cache_creation_input_tokens ?? 0)} tokens written to the cache`],
    [estimateCostFromUsage(model, { ...zero, cache_read_input_tokens: u.cache_read_input_tokens }),
      `${formatTokens(u.cache_read_input_tokens ?? 0)} tokens read from the cache`],
    [estimateCostFromUsage(model, { ...zero, input_tokens: u.input_tokens }),
      `${formatTokens(u.input_tokens ?? 0)} uncached input tokens`],
    [estimateCostFromUsage(model, { ...zero, output_tokens: u.output_tokens }),
      `${formatTokens(u.output_tokens ?? 0)} output tokens`],
  ]
  return parts.reduce((a, b) => (b[0] > a[0] ? b : a))[1]
}

/** `explained` holds the turns another finding already names, and the ones
 *  that wrote the cache for the first time: every session pays for those. */
function detectExpensiveTurns(scoped: AssistantTurn[], explained: ReadonlySet<string>): Finding | null {
  const priced = scoped.filter(a => a.cost > 0)
  if (priced.length < MIN_TURNS_FOR_COST) return null
  const total = priced.reduce((s, a) => s + a.cost, 0)
  const sorted = priced.map(a => a.cost).sort((x, y) => x - y)
  const median = sorted[Math.floor(sorted.length / 2)]
  const floor = Math.max(total * EXPENSIVE_SHARE, median * EXPENSIVE_OVER_MEDIAN, EXPENSIVE_MIN_USD)
  const top = priced
    .filter(a => a.cost >= floor && !explained.has(a.turn.uuid))
    .sort((a, b) => b.cost - a.cost)
    .slice(0, 3)
  if (top.length === 0) return null

  const share = top.reduce((s, a) => s + a.cost, 0) / total
  return {
    id: 'expensive-turns',
    kind: 'expensive-turns',
    severity: bySeverity(share, 0.3, 0.15),
    title: `${plural(top.length, 'turn')} ${top.length === 1 ? 'accounts' : 'account'} for ${Math.round(share * 100)}% of the orchestrator's estimated spend`,
    detail: top
      .map(a => `#${a.ordinal} cost ${formatCost(a.cost)}${a.turn.model && a.turn.usage ? `, mostly ${mainCostDriver(a.turn.model, a.turn.usage)}` : ''}`)
      .join('. ') + `. The typical turn costs ${formatCost(median)}.`,
    links: top.map(a => ({ label: `#${a.ordinal} · ${formatCost(a.cost)}`, turn_uuid: a.turn.uuid })),
  }
}

// ─── Tool results ────────────────────────────────────────────────────────────

interface ToolResultRef {
  name: string
  hint: string
  tokens: number
  is_error: boolean
  content: string
  turn_uuid: string
}

/** The one argument that tells two calls of the same tool apart */
function toolHint(input: Record<string, unknown>): string {
  for (const key of ['file_path', 'path', 'command', 'pattern', 'url', 'query', 'description', 'skill']) {
    const v = input[key]
    if (typeof v !== 'string' || !v) continue
    return key === 'file_path' || key === 'path' ? v.split('/').pop() ?? v : clip(v, 40)
  }
  return ''
}

/** Every tool result in the window, in order, named after the call that produced it */
function toolResults(turns: readonly ReplayTurn[], win: TimeWindow | null): ToolResultRef[] {
  const calls = new Map<string, { name: string; hint: string }>()
  for (const t of turns) {
    for (const c of t.tool_calls ?? []) calls.set(c.id, { name: c.name, hint: toolHint(c.input) })
  }
  const out: ToolResultRef[] = []
  for (const t of turns) {
    if (!t.tool_results || !inWindow(t.timestamp, win)) continue
    for (const r of t.tool_results) {
      const call = calls.get(r.tool_use_id)
      out.push({
        name: call?.name || 'Tool',
        hint: call?.hint ?? '',
        tokens: Math.ceil(r.content.length / CHARS_PER_TOKEN),
        is_error: r.is_error,
        content: r.content,
        turn_uuid: t.uuid,
      })
    }
  }
  return out
}

function detectLargeToolResults(results: ToolResultRef[]): Finding | null {
  const large = results.filter(r => r.tokens >= LARGE_RESULT_TOKENS).sort((a, b) => b.tokens - a.tokens)
  if (large.length === 0) return null
  const sum = large.reduce((s, r) => s + r.tokens, 0)
  const top = large.slice(0, 3)
  const name = (r: ToolResultRef) => (r.hint ? `${r.name} ${r.hint}` : r.name)
  return {
    id: 'large-tool-results',
    kind: 'large-tool-results',
    severity: bySeverity(large[0].tokens, 50_000, 25_000),
    title: `${plural(large.length, 'tool result')} added about ${formatTokens(sum)} tokens to the context`,
    detail: `The largest: ${top.map(r => `${name(r)} (~${formatTokens(r.tokens)})`).join(', ')}. ` +
      `Sizes are estimated at ${CHARS_PER_TOKEN} characters per token. Every later turn carries them until a compaction.`,
    links: top.map(r => ({ label: `${clip(name(r), 32)} · ~${formatTokens(r.tokens)}`, turn_uuid: r.turn_uuid })),
    more: large.length - top.length,
  }
}

/** How often each tool appears, most frequent first: "Bash ×4, Read" */
function toolMix(results: ToolResultRef[]): string {
  const counts = new Map<string, number>()
  for (const r of results) counts.set(r.name, (counts.get(r.name) ?? 0) + 1)
  return [...counts].sort((a, b) => b[1] - a[1]).map(([name, n]) => (n > 1 ? `${name} ×${n}` : name)).join(', ')
}

/** Runs of tool calls that failed one after the other, longest first */
function detectRetryStorms(results: ToolResultRef[]): Finding[] {
  const storms: ToolResultRef[][] = []
  let run: ToolResultRef[] = []
  const close = () => { if (run.length >= RETRY_STORM_LENGTH) storms.push(run); run = [] }
  for (const r of results) {
    if (r.is_error) run.push(r)
    else close()
  }
  close()

  return storms.sort((a, b) => b.length - a.length).slice(0, 3).map(storm => ({
    id: `retry-storm-${storm[0].turn_uuid}`,
    kind: 'retry-storm' as const,
    severity: storm.length >= 6 ? 'high' as const : 'medium' as const,
    title: `${storm.length} tool calls failed in a row (${toolMix(storm)})`,
    detail: `First error: “${clip(storm[0].content, 160)}”`,
    links: [
      { label: 'First failure', turn_uuid: storm[0].turn_uuid },
      { label: 'Last failure', turn_uuid: storm[storm.length - 1].turn_uuid },
    ],
  }))
}

// ─── Agents ──────────────────────────────────────────────────────────────────

function detectFailedAgents(agents: readonly AgentRun[], workflows: readonly WorkflowRun[], win: TimeWindow | null): Finding | null {
  const scoped = agents.filter(a => intersectsWindow(a.start, a.end, win))
  const failed = scoped.filter(a => a.outcome === 'failed' || a.workflow?.state === 'error')
  const killed = scoped.filter(a => a.outcome === 'killed' && !failed.includes(a))
  const runs = workflows.filter(w => intersectsWindow(w.start, w.end, win) && (w.status === 'failed' || w.status === 'killed'))
  const bad = [...failed, ...killed]
  if (bad.length === 0 && runs.length === 0) return null

  const stopped = (n: number) => `${n === 1 ? 'was' : 'were'} stopped`
  // No "of N agents": the Agents tab counts a Workflow run once, and its agents are counted here
  const counts = failed.length > 0
    ? `${plural(failed.length, 'agent')} failed${killed.length > 0 ? ` and ${killed.length} ${stopped(killed.length)}` : ''}`
    : `${plural(killed.length, 'agent')} ${stopped(killed.length)}`
  const errors = bad.filter(a => a.workflow?.error).slice(0, 2).map(a => `${clip(a.description, 40)}: ${clip(a.workflow?.error ?? '', 120)}`)
  const runErrors = runs.map(w => `Workflow ${w.name} ${w.status === 'killed' ? 'was stopped' : 'failed'}${w.error ? `: ${clip(w.error, 120)}` : ''}`)
  const links: FindingLink[] = [
    ...runs.map(w => ({ label: `Workflow ${clip(w.name, 28)}`, workflow_id: w.id })),
    ...bad.map(a => ({ label: clip(a.description || a.agent_type || a.id, 36), agent_id: a.id })),
  ]
  const more = links.length - MAX_LINKS
  return {
    id: 'failed-agents',
    kind: 'failed-agents',
    severity: failed.length > 0 || runs.some(w => w.status === 'failed') ? 'high' : 'medium',
    title: bad.length > 0 ? counts : `${plural(runs.length, 'Workflow run')} did not complete`,
    detail: [...errors, ...runErrors].join('. ')
      || (more > 0 ? 'Open an agent to read its last turns. The Agents tab lists them all.' : 'Open an agent to read its last turns.'),
    links: links.slice(0, MAX_LINKS),
    more: Math.max(more, 0),
  }
}

// ─── Cache breaks ────────────────────────────────────────────────────────────

/** The same request with `missed` prompt tokens read from the cache instead of
 *  written to it, or sent uncached */
function withCacheHit(u: TurnUsage, missed: number): TurnUsage {
  const written = u.cache_creation_input_tokens ?? 0
  const fromWrite = Math.min(missed, written)
  const fromInput = Math.min(missed - fromWrite, u.input_tokens ?? 0)
  const keep = written > 0 ? (written - fromWrite) / written : 0
  return {
    ...u,
    input_tokens: (u.input_tokens ?? 0) - fromInput,
    cache_creation_input_tokens: written - fromWrite,
    cache_read_input_tokens: (u.cache_read_input_tokens ?? 0) + fromWrite + fromInput,
    cache_creation: u.cache_creation && {
      ephemeral_5m_input_tokens: u.cache_creation.ephemeral_5m_input_tokens * keep,
      ephemeral_1h_input_tokens: u.cache_creation.ephemeral_1h_input_tokens * keep,
    },
  }
}

type CacheBreakCause =
  | { kind: 'model'; from: string; to: string }
  | { kind: 'pause'; ms: number }
  | { kind: 'prefix' }

interface CacheBreak {
  at: AssistantTurn
  missed: number
  extra: number
  cause: CacheBreakCause
}

function formatPause(ms: number): string {
  const min = Math.round(ms / 60_000)
  if (min < 120) return `${min} min`
  const h = Math.round(min / 60)
  return h < 48 ? `${h} h` : `${Math.round(h / 24)} days`
}

function describeCause(c: CacheBreakCause): string {
  switch (c.kind) {
    case 'model': return `the model changed from ${modelLabel(c.from) ?? c.from} to ${modelLabel(c.to) ?? c.to}`
    case 'pause': return `after a pause of ${formatPause(c.ms)}, long enough for the cache to expire`
    case 'prefix': return 'the start of the prompt changed'
  }
}

/** Several breaks in one or two sentences: how many had each cause, then the largest */
function summarizeCauses(breaks: CacheBreak[], largest: CacheBreak): string {
  const pauses = breaks.flatMap(b => (b.cause.kind === 'pause' ? [b.cause.ms] : []))
  const models = breaks.filter(b => b.cause.kind === 'model').length
  const prefixes = breaks.filter(b => b.cause.kind === 'prefix').length
  const parts = [
    pauses.length > 0 ? `${pauses.length} came after a pause long enough for the cache to expire (the longest ${formatPause(Math.max(...pauses))})` : '',
    models > 0 ? `${models} followed a model change` : '',
    prefixes > 0 ? `${prefixes} came when the start of the prompt changed` : '',
  ].filter(Boolean)
  const causes = parts.length === 1
    ? `All ${parts[0]}`
    : `Of the ${breaks.length}, ${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
  return `${causes}. The largest, #${largest.at.ordinal}, re-sent ${formatTokens(largest.missed)} tokens.`
}

/** Requests that could read a cache: sub-agent lines in the main log keep their
 *  own, and a synthetic turn made no request */
function cachedRequests(all: AssistantTurn[]): AssistantTurn[] {
  return all.filter(a => a.turn.usage && a.turn.model && a.turn.model !== '<synthetic>' && !a.turn.is_sidechain)
}

/** Turns that wrote the cache before the session could read most of its prompt
 *  back. The first request often reads a system prompt another session cached,
 *  so a first read is not yet a warm cache. */
function coldStart(all: AssistantTurn[]): string[] {
  const requests = cachedRequests(all)
  const warm = requests.findIndex(a => {
    const u = a.turn.usage as TurnUsage
    return (u.cache_read_input_tokens ?? 0) >= promptTokens(u) * CACHE_BREAK_MISSED_SHARE
  })
  return requests.slice(0, warm < 0 ? requests.length : warm).map(a => a.turn.uuid)
}

function findCacheBreaks(all: AssistantTurn[], compactions: readonly CompactionEvent[], win: TimeWindow | null): CacheBreak[] {
  const requests = cachedRequests(all)
  const breaks: CacheBreak[] = []
  for (let i = 1; i < requests.length; i++) {
    const prev = requests[i - 1]
    const cur = requests[i]
    if (!inWindow(cur.turn.timestamp, win)) continue
    // A compaction replaces the prompt, so nothing of it could have been read back
    if (compactions.some(c => c.turn_index > prev.index && c.turn_index <= cur.index)) continue
    const usage = cur.turn.usage as TurnUsage
    const model = cur.turn.model as string
    // What the previous request left in the cache and this one still sent
    const reusable = Math.min(promptTokens(prev.turn.usage as TurnUsage), promptTokens(usage))
    const missed = reusable - (usage.cache_read_input_tokens ?? 0)
    if (reusable < CACHE_BREAK_MIN_PROMPT || missed < reusable * CACHE_BREAK_MISSED_SHARE) continue

    const actual = estimateCostFromUsage(model, usage)
    const cached = estimateCostFromUsage(model, withCacheHit(usage, missed))
    const pause = cur.time - prev.time
    const before = prev.turn.model as string
    const cause: CacheBreakCause = before !== model
      ? { kind: 'model', from: before, to: model }
      : pause >= CACHE_TTL_MS
        ? { kind: 'pause', ms: pause }
        : { kind: 'prefix' }
    // The turn's cost comes from the server's rate table; only the ratio is taken here
    breaks.push({ at: cur, missed, extra: actual > 0 ? cur.cost * (1 - cached / actual) : 0, cause })
  }
  return breaks
}

function detectCacheBreaks(breaks: CacheBreak[], total: number): Finding | null {
  if (breaks.length === 0) return null
  const extra = breaks.reduce((s, b) => s + b.extra, 0)
  const top = [...breaks].sort((a, b) => b.extra - a.extra).slice(0, MAX_LINKS)
  return {
    id: 'cache-breaks',
    kind: 'cache-breaks',
    severity: bySeverity(total > 0 ? extra / total : 0, 0.1, 0.03),
    title: `The prompt cache broke on ${plural(breaks.length, 'turn')}, costing about ${formatCost(extra)} more`,
    detail: breaks.length === 1
      ? `#${top[0].at.ordinal} re-sent ${formatTokens(top[0].missed)} tokens the cache should have held: ${describeCause(top[0].cause)}.`
      : summarizeCauses(breaks, top[0]),
    links: top.map(b => ({ label: `#${b.at.ordinal} · ${formatCost(b.extra)}`, turn_uuid: b.at.turn.uuid })),
    more: breaks.length - top.length,
  }
}

// ─── Report ──────────────────────────────────────────────────────────────────

const SEVERITY_RANK: Record<FindingSeverity, number> = { high: 0, medium: 1, info: 2 }
const KIND_RANK: Record<FindingKind, number> = {
  'failed-agents': 0,
  'retry-storm': 1,
  'cache-breaks': 2,
  'expensive-turns': 3,
  'large-tool-results': 4,
}

export function diagnoseSession({ turns, compactions = [], agents = [], workflows = [], window: win = null }: DiagnosisInput): Finding[] {
  const all = assistantTurns(turns)
  const scoped = all.filter(a => inWindow(a.turn.timestamp, win))
  const results = toolResults(turns, win)
  const breaks = findCacheBreaks(all, compactions, win)
  const explained = new Set([...coldStart(all), ...breaks.map(b => b.at.turn.uuid)])
  const findings = [
    detectFailedAgents(agents, workflows, win),
    ...detectRetryStorms(results),
    detectCacheBreaks(breaks, scoped.reduce((s, a) => s + a.cost, 0)),
    detectExpensiveTurns(scoped, explained),
    detectLargeToolResults(results),
  ].filter((f): f is Finding => f !== null)
  return findings.sort((a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || KIND_RANK[a.kind] - KIND_RANK[b.kind])
}
