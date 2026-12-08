import type { SessionMeta } from '@/types/claude'
import { sessionCost } from '@/lib/pricing'
import { projectDisplayName } from '@/lib/decode'
import { modelLabel } from '@/lib/model-label'
import { toolDisplayName } from '@/lib/tool-categories'

// The year in review, as numbers and as copy. Everything here is an aggregate:
// no prompt text and no path beyond a project folder name, because the result
// ends up on a card people post in public.

export type WrappedSession = Pick<
  SessionMeta,
  | 'project_path' | 'start_time' | 'user_message_count' | 'assistant_message_count'
  | 'tool_counts' | 'skill_counts' | 'input_tokens' | 'output_tokens'
  | 'cache_creation_input_tokens' | 'cache_read_input_tokens'
  | 'message_hours' | 'user_message_timestamps' | 'model_usage' | 'agent_model_usage'
  | 'reported_cost' | 'agent_count' | 'uses_task_agent' | 'uses_mcp'
> & { has_compaction?: boolean }

export type ArchetypeId =
  | 'night-owl' | 'early-bird' | 'orchestrator' | 'weekend-warrior' | 'marathoner'
  | 'explorer' | 'builder' | 'shell-whisperer' | 'juggler' | 'loyalist' | 'pair-programmer'

export interface Archetype {
  id: ArchetypeId
  name: string
  tagline: string
  /** The number that earned it */
  proof: string
}

export type RankId = 'F' | 'E' | 'D' | 'C' | 'B' | 'A' | 'S' | 'SS' | 'SSS' | 'G'

export const RANKS: RankId[] = ['F', 'E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS', 'G']

export interface MasteryAxis {
  key: 'volume' | 'consistency' | 'delegation' | 'toolbox' | 'efficiency'
  label: string
  /** 0..1 */
  value: number
}

export interface Mastery {
  rank: RankId
  title: string
  line: string
  /** 0..100, the mean of the axes */
  score: number
  axes: MasteryAxis[]
}

export interface WrappedData {
  year: number
  sessions: number
  messages: number
  active_days: number
  /** Distinct (day, hour) slots with activity. A transcript's user lines include
   *  tool results, so these timestamps measure activity, not typed prompts. */
  active_hours: number
  longest_streak_days: number
  first_day: string | null
  total_cost: number
  /** Every token billed: fresh input, output, cache writes and cache reads */
  total_tokens: number
  input_tokens: number
  output_tokens: number
  cache_read_tokens: number
  cache_write_tokens: number
  cache_hit_rate: number
  project_count: number
  top_projects: Array<{ name: string; sessions: number; share: number }>
  tool_calls: number
  /** Distinct tools called at least once, MCP tools included */
  tool_variety: number
  top_tools: Array<{ name: string; calls: number; share: number }>
  /** Shares of all tool calls, 0..1 */
  tool_mix: { edit: number; explore: number; shell: number; agent: number; mcp: number }
  models: Array<{ label: string; share: number }>
  /** Messages per local hour of day */
  hours: number[]
  busiest_hour: number | null
  night_share: number
  morning_share: number
  weekend_share: number
  /** Activity per day of the week, Monday first */
  weekdays: number[]
  busiest_day: { date: string; messages: number } | null
  biggest_session: { messages: number; project: string; date: string } | null
  agents: { count: number; sessions: number }
  mcp_sessions: number
  skill_calls: number
  top_skill: { name: string; calls: number } | null
  /** Most invoked skills, plugin prefix dropped from the name */
  top_skills: Array<{ name: string; calls: number; share: number }>
  skill_variety: number
  compacted_sessions: number
  archetype: Archetype
  mastery: Mastery
}

export interface WrappedCopy {
  volume: string
  time: string
  tokens: string
  cost: string
  tools: string
  skills: string
  clock: string
  streak: string
  projects: string
  models: string
  agents: string
  marathon: string
}

// ─── Helpers ────────────────────────────────────────────────────────────────

/** Days since epoch for a yyyy-MM-dd string; avoids local/UTC mixing around DST. */
function epochDay(day: string): number {
  return Math.floor(new Date(day + 'T00:00:00Z').getTime() / 86_400_000)
}

export function longestStreak(days: Iterable<string>): number {
  const sorted = Array.from(new Set(days)).sort()
  let best = 0
  let run = 0
  let prev: number | null = null
  for (const day of sorted) {
    const d = epochDay(day)
    run = prev !== null && d === prev + 1 ? run + 1 : 1
    best = Math.max(best, run)
    prev = d
  }
  return best
}

function localDay(d: Date): string {
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

function bump<K>(m: Map<K, number>, key: K, by = 1) {
  m.set(key, (m.get(key) ?? 0) + by)
}

function ranked<K>(m: Map<K, number>): Array<[K, number]> {
  return Array.from(m.entries()).sort((a, b) => b[1] - a[1])
}

const EDIT_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit'])
const EXPLORE_TOOLS = new Set(['Read', 'Grep', 'Glob', 'LS', 'WebFetch', 'WebSearch', 'ToolSearch', 'NotebookRead'])
const SHELL_TOOLS = new Set(['Bash', 'BashOutput', 'KillShell', 'KillBash'])
const AGENT_TOOLS = new Set(['Task', 'Agent', 'Workflow'])

export function hourLabel(h: number | null): string {
  if (h === null) return '—'
  const period = h >= 12 ? 'PM' : 'AM'
  const display = h % 12 === 0 ? 12 : h % 12
  return `${display} ${period}`
}

export function compact(n: number): string {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 10_000) return `${Math.round(n / 1_000)}K`
  return Math.round(n).toLocaleString('en-US')
}

export function money(usd: number): string {
  if (usd >= 10_000) return `$${(usd / 1_000).toFixed(1)}K`
  if (usd >= 100) return `$${Math.round(usd).toLocaleString('en-US')}`
  return `$${usd.toFixed(2)}`
}

export const pct = (x: number) => `${Math.round(x * 100)}%`

// ─── Archetype ──────────────────────────────────────────────────────────────

type Stats = Omit<WrappedData, 'archetype' | 'mastery'>

export const ARCHETYPE_NAMES: Record<ArchetypeId, string> = {
  'night-owl': 'The Night Owl',
  'early-bird': 'The Early Bird',
  'orchestrator': 'The Orchestrator',
  'weekend-warrior': 'The Weekend Warrior',
  'marathoner': 'The Marathoner',
  'explorer': 'The Explorer',
  'builder': 'The Builder',
  'shell-whisperer': 'The Shell Whisperer',
  'juggler': 'The Juggler',
  'loyalist': 'The Loyalist',
  'pair-programmer': 'The Pair Programmer',
}

/** Each candidate scores value / threshold; the highest score at or above 1 wins,
 *  so the trait that stands out most from its own bar names the year. */
function pickArchetype(s: Stats): Archetype {
  const topShare = s.top_projects[0]?.share ?? 0
  const candidates: Array<Omit<Archetype, 'name'> & { score: number }> = [
    {
      id: 'night-owl', score: s.night_share / 0.25,
      tagline: 'The best ideas show up after everyone logs off.',
      proof: `${pct(s.night_share)} of your messages landed between 10 PM and 5 AM`,
    },
    {
      id: 'early-bird', score: s.morning_share / 0.25,
      tagline: 'First prompt before first coffee.',
      proof: `${pct(s.morning_share)} of your messages landed before 9 AM`,
    },
    {
      id: 'orchestrator',
      score: s.sessions > 0 ? (s.agents.count / s.sessions) / 1.5 : 0,
      tagline: 'Why do it yourself when a fleet can?',
      proof: `${s.agents.count.toLocaleString('en-US')} sub-agents dispatched`,
    },
    {
      id: 'weekend-warrior', score: s.weekend_share / 0.35,
      tagline: 'Saturdays are for side projects.',
      proof: `${pct(s.weekend_share)} of your activity happened on a weekend`,
    },
    {
      id: 'marathoner', score: s.longest_streak_days / 21,
      tagline: 'Consistency is a superpower.',
      proof: `${s.longest_streak_days} days in a row without missing one`,
    },
    {
      id: 'explorer', score: s.tool_mix.explore / 0.55,
      tagline: 'Read everything, then change one line.',
      proof: `${pct(s.tool_mix.explore)} of your tool calls were reading and searching`,
    },
    {
      id: 'builder', score: s.tool_mix.edit / 0.3,
      tagline: 'Less talk, more diff.',
      proof: `${pct(s.tool_mix.edit)} of your tool calls wrote code`,
    },
    {
      id: 'shell-whisperer', score: s.tool_mix.shell / 0.4,
      tagline: 'If it has a CLI, you ran it.',
      proof: `${pct(s.tool_mix.shell)} of your tool calls were shell commands`,
    },
    {
      id: 'juggler',
      score: topShare < 0.35 ? s.project_count / 12 : 0,
      tagline: 'One repo is never enough.',
      proof: `${s.project_count} projects, none of them the clear favorite`,
    },
    {
      id: 'loyalist',
      score: s.sessions >= 20 ? topShare / 0.7 : 0,
      tagline: 'One repo. All in.',
      proof: `${pct(topShare)} of your sessions went to ${s.top_projects[0]?.name ?? 'one project'}`,
    },
  ]
  const best = candidates.sort((a, b) => b.score - a.score)[0]
  if (best && best.score >= 1) {
    const { score: _score, ...archetype } = best
    void _score
    return { ...archetype, name: ARCHETYPE_NAMES[archetype.id] }
  }
  return {
    id: 'pair-programmer', name: ARCHETYPE_NAMES['pair-programmer'],
    tagline: 'A little of everything, always in good company.',
    proof: `${s.sessions.toLocaleString('en-US')} sessions, no single habit running the show`,
  }
}

// ─── Mastery rank ───────────────────────────────────────────────────────────

const RANK_TABLE: Array<{ floor: number; rank: RankId; title: string; line: string }> = [
  // G needs every axis at its ceiling: it exists, but next to nobody gets it.
  { floor: 100, rank: 'G', title: 'GOAT', line: 'Off the chart. Are you sure you are not the model?' },
  { floor: 97, rank: 'SSS', title: 'Legend', line: 'People will ask for your settings file. Do not give it to them.' },
  { floor: 92, rank: 'SS', title: 'Maestro', line: 'You do not use Claude Code. You conduct it.' },
  { floor: 85, rank: 'S', title: 'Virtuoso', line: 'Claude Code is an instrument and you play it.' },
  { floor: 72, rank: 'A', title: 'Expert', line: 'You know where every lever is, and you pull them.' },
  { floor: 58, rank: 'B', title: 'Power User', line: 'Well past the basics. The fun part starts here.' },
  { floor: 44, rank: 'C', title: 'Regular', line: 'A solid habit. A few tricks left to steal.' },
  { floor: 30, rank: 'D', title: 'Apprentice', line: 'You have the basics. Now let it off the leash.' },
  { floor: 0, rank: 'E', title: 'Tourist', line: 'You came, you prompted, you left.' },
  // Nobody is graded F: it is only where the reveal starts its climb, so that
  // everyone gets to watch the letter move at least once.
  { floor: -1, rank: 'F', title: 'Hello, World', line: '' },
]

/** The year whose Wrapped the app should be pushing on `now`, or null. The
 *  season runs from December 1st to January 15th: in January it is still
 *  last year's story that people have not seen yet. */
export function wrappedSeason(now: Date): number | null {
  if (now.getMonth() === 11) return now.getFullYear()
  if (now.getMonth() === 0 && now.getDate() <= 15) return now.getFullYear() - 1
  return null
}

/** The rank a 0..100 score earns. Never F: the lowest grade handed out is E. */
export function rankForScore(score: number): RankId {
  return RANK_TABLE.find(r => r.rank !== 'F' && score >= r.floor)?.rank ?? 'E'
}

export function rankTitle(rank: RankId): string {
  return RANK_TABLE.find(r => r.rank === rank)?.title ?? ''
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, Number.isFinite(x) ? x : 0))

/** A tongue-in-cheek grade from five habits, each scored 0..1 against a bar a
 *  heavy user reaches: how much, how regularly, how delegated, how wide a
 *  toolbox, how well the cache is used. */
function gradeMastery(s: Stats): Mastery {
  const n = Math.max(1, s.sessions)
  const axes: MasteryAxis[] = [
    { key: 'volume', label: 'Volume', value: clamp01(Math.log10(s.sessions + 1) / 3.5) },
    { key: 'consistency', label: 'Consistency', value: clamp01(0.5 * (s.longest_streak_days / 30) + 0.5 * (s.active_days / 200)) },
    {
      key: 'delegation', label: 'Delegation',
      value: clamp01(0.6 * clamp01((s.agents.sessions / n) / 0.3) + 0.4 * clamp01(Math.log10(s.agents.count + 1) / 3)),
    },
    {
      key: 'toolbox', label: 'Toolbox',
      value: clamp01(0.5 * clamp01(s.tool_variety / 25) + 0.25 * clamp01((s.mcp_sessions / n) / 0.2) + 0.25 * clamp01(s.skill_calls / 50)),
    },
    { key: 'efficiency', label: 'Efficiency', value: s.sessions > 0 ? clamp01((s.cache_hit_rate - 0.5) / 0.45) : 0 },
  ]
  const score = Math.round((axes.reduce((a, x) => a + x.value, 0) / axes.length) * 100)
  const row = RANK_TABLE.find(r => r.rank === rankForScore(score))!
  return { rank: row.rank, title: row.title, line: row.line, score, axes }
}

// ─── Aggregation ────────────────────────────────────────────────────────────

export function buildWrapped(all: WrappedSession[], year: number): WrappedData {
  const sessions = all.filter(s => s.start_time && s.start_time.startsWith(String(year)))

  const sessionDays: string[] = []
  const projects = new Map<string, number>()
  const tools = new Map<string, number>()
  const skills = new Map<string, number>()
  const modelCost = new Map<string, number>()
  const activityByDay = new Map<string, number>()
  const hourSlots = new Set<string>()
  const hours = new Array(24).fill(0) as number[]
  const weekdays = new Array(7).fill(0) as number[]
  let cost = 0, messages = 0
  let inputTok = 0, outputTok = 0, cacheRead = 0, cacheWrite = 0
  let weekendStamps = 0, stamps = 0
  let agentCount = 0, agentSessions = 0, mcpSessions = 0, compacted = 0
  let biggest: WrappedData['biggest_session'] = null

  for (const s of sessions) {
    sessionDays.push(s.start_time.slice(0, 10))
    cost += sessionCost(s as SessionMeta)
    const sessionMessages = s.user_message_count + s.assistant_message_count
    messages += sessionMessages
    inputTok += s.input_tokens
    outputTok += s.output_tokens
    cacheRead += s.cache_read_input_tokens ?? 0
    cacheWrite += s.cache_creation_input_tokens ?? 0

    const project = projectDisplayName(s.project_path)
    bump(projects, project)
    if (!biggest || sessionMessages > biggest.messages) {
      biggest = { messages: sessionMessages, project, date: s.start_time.slice(0, 10) }
    }

    for (const [tool, calls] of Object.entries(s.tool_counts)) bump(tools, tool, calls)
    for (const [skill, calls] of Object.entries(s.skill_counts ?? {})) bump(skills, skillName(skill), calls)
    for (const [model, usage] of Object.entries(s.model_usage ?? {})) {
      if (model === '<synthetic>') continue
      bump(modelCost, model, sessionCost({ ...(s as SessionMeta), model_usage: { [model]: usage }, reported_cost: null }))
    }
    for (const h of s.message_hours) hours[h] = (hours[h] ?? 0) + 1
    for (const ts of s.user_message_timestamps) {
      const d = new Date(ts)
      if (Number.isNaN(d.getTime())) continue
      const day = localDay(d)
      bump(activityByDay, day)
      hourSlots.add(`${day}T${d.getHours()}`)
      stamps++
      weekdays[(d.getDay() + 6) % 7]++
      if (d.getDay() === 0 || d.getDay() === 6) weekendStamps++
    }

    const agents = s.agent_count ?? 0
    agentCount += agents
    if (agents > 0 || s.uses_task_agent) agentSessions++
    if (s.uses_mcp) mcpSessions++
    if (s.has_compaction) compacted++
  }

  const toolCalls = Array.from(tools.values()).reduce((a, b) => a + b, 0)
  const mix = { edit: 0, explore: 0, shell: 0, agent: 0, mcp: 0 }
  for (const [tool, calls] of tools) {
    if (EDIT_TOOLS.has(tool)) mix.edit += calls
    else if (EXPLORE_TOOLS.has(tool)) mix.explore += calls
    else if (SHELL_TOOLS.has(tool)) mix.shell += calls
    else if (AGENT_TOOLS.has(tool)) mix.agent += calls
    else if (tool.startsWith('mcp__')) mix.mcp += calls
  }
  const share = (n: number, of: number) => (of > 0 ? n / of : 0)

  const hourTotal = hours.reduce((a, b) => a + b, 0)
  const sumHours = (from: number, to: number) => {
    let n = 0
    for (let h = from; h !== to; h = (h + 1) % 24) n += hours[h]
    return n
  }
  const modelTotal = Array.from(modelCost.values()).reduce((a, b) => a + b, 0)
  const days = ranked(activityByDay)
  const topSkill = ranked(skills)[0]
  const skillCalls = Array.from(skills.values()).reduce((a, b) => a + b, 0)
  // Everything sent as prompt context: fresh input, cache writes and cache reads.
  const context = inputTok + cacheRead + cacheWrite
  const sortedDays = Array.from(new Set(sessionDays)).sort()

  const stats: Stats = {
    year,
    sessions: sessions.length,
    messages,
    active_days: sortedDays.length,
    active_hours: hourSlots.size,
    longest_streak_days: longestStreak(sessionDays),
    first_day: sortedDays[0] ?? null,
    total_cost: cost,
    total_tokens: inputTok + outputTok + cacheRead + cacheWrite,
    input_tokens: inputTok,
    output_tokens: outputTok,
    cache_read_tokens: cacheRead,
    cache_write_tokens: cacheWrite,
    cache_hit_rate: share(cacheRead, context),
    project_count: projects.size,
    top_projects: ranked(projects).slice(0, 3).map(([name, n]) => ({ name, sessions: n, share: share(n, sessions.length) })),
    tool_calls: toolCalls,
    tool_variety: tools.size,
    top_tools: ranked(tools).slice(0, 5).map(([name, calls]) => ({ name: toolDisplayName(name), calls, share: share(calls, toolCalls) })),
    tool_mix: {
      edit: share(mix.edit, toolCalls),
      explore: share(mix.explore, toolCalls),
      shell: share(mix.shell, toolCalls),
      agent: share(mix.agent, toolCalls),
      mcp: share(mix.mcp, toolCalls),
    },
    models: ranked(modelCost).slice(0, 3).map(([id, c]) => ({ label: modelLabel(id) ?? id, share: share(c, modelTotal) })),
    hours,
    busiest_hour: hourTotal > 0 ? hours.indexOf(Math.max(...hours)) : null,
    night_share: share(sumHours(22, 5), hourTotal),
    morning_share: share(sumHours(5, 9), hourTotal),
    weekend_share: share(weekendStamps, stamps),
    weekdays,
    busiest_day: days[0] ? { date: days[0][0], messages: days[0][1] } : null,
    biggest_session: biggest,
    agents: { count: agentCount, sessions: agentSessions },
    mcp_sessions: mcpSessions,
    skill_calls: skillCalls,
    top_skill: topSkill ? { name: skillName(topSkill[0]), calls: topSkill[1] } : null,
    top_skills: ranked(skills).slice(0, 5).map(([name, calls]) => ({ name: skillName(name), calls, share: share(calls, skillCalls) })),
    skill_variety: skills.size,
    compacted_sessions: compacted,
  }
  return { ...stats, archetype: pickArchetype(stats), mastery: gradeMastery(stats) }
}

// ─── Copy ───────────────────────────────────────────────────────────────────

/** Stable per-person variety: the same year always reads the same, two people
 *  in the same tier usually do not get the same line. */
function seedOf(d: WrappedData): number {
  return (d.year * 31 + d.sessions * 17 + d.messages * 7 + d.tool_calls) >>> 0
}

/** `plugin:skill` reads better as just `skill` on a slide. */
function skillName(raw: string): string {
  return raw.split(':').pop() || raw
}

function pick(seed: number, salt: number, lines: string[]): string {
  return lines[(seed + salt * 2654435761) % lines.length >>> 0] ?? lines[0]
}

/** First tier whose floor the value reaches; tiers are listed highest first. */
function tier<T>(value: number, tiers: Array<[number, T]>): T {
  for (const [floor, v] of tiers) if (value >= floor) return v
  return tiers[tiers.length - 1][1]
}

const NOVEL_TOKENS = 120_000

export function wrappedCopy(d: WrappedData): WrappedCopy {
  const seed = seedOf(d)
  const hoursPerDay = d.active_days > 0 ? Math.round(d.active_hours / d.active_days) : 0
  const novels = Math.round(d.output_tokens / NOVEL_TOKENS)
  const coffees = Math.round(d.total_cost / 5)
  const topTool = d.top_tools[0]
  const topProject = d.top_projects[0]
  const topModel = d.models[0]
  const h = d.busiest_hour

  return {
    volume: tier(d.sessions, [
      [1000, pick(seed, 1, [
        'At this point Claude should be on the org chart.',
        'That is not a tool anymore. That is a coworker.',
        'Some people have fewer conversations with their family.',
      ])],
      [300, pick(seed, 1, [
        'Basically a standing meeting, minus the meeting.',
        'Claude has seen more of your code than your reviewers.',
        'You two finish each other’s functions.',
      ])],
      [50, pick(seed, 1, [
        'A solid working relationship. No awkward small talk.',
        'Past the honeymoon phase, into the shipping phase.',
      ])],
      [0, pick(seed, 1, [
        'Just getting started. Next year is going to be loud.',
        'A quiet year. The terminal misses you.',
      ])],
    ]),

    time: tier(d.active_hours, [
      [1000, `About ${hoursPerDay} hours on a day you showed up. Your keyboard wants a raise.`],
      [300, pick(seed, 2, [
        `Roughly ${Math.round(d.active_hours / 8)} full working days of back-and-forth.`,
        `About ${hoursPerDay} hours on a day you showed up. Steady hands.`,
      ])],
      [40, `That is ${Math.round(d.active_hours / 8)} working days. In, done, out.`],
      [0, 'Short visits, sharp questions.'],
    ]),

    tokens: novels >= 2
      ? pick(seed, 3, [
          `Claude wrote you the equivalent of ${novels.toLocaleString('en-US')} novels. None were about dragons.`,
          `${novels.toLocaleString('en-US')} novels’ worth of output. Mostly diffs. Some apologies.`,
          `That is ${novels.toLocaleString('en-US')} novels of output, and you skimmed most of it.`,
        ])
      : 'A light read. Call it a novella.',

    cost: tier(d.total_cost, [
      [5000, pick(seed, 4, [
        `That is ${coffees.toLocaleString('en-US')} flat whites. Somebody’s finance team is sweating.`,
        'At API prices you would own a small car by now.',
      ])],
      [500, pick(seed, 4, [
        `Or ${coffees.toLocaleString('en-US')} flat whites, if you bill in coffee.`,
        'Your subscription is doing some heavy lifting.',
      ])],
      [20, `About ${coffees.toLocaleString('en-US')} coffees. Cheaper than a junior, quieter too.`],
      [0, 'Loose change. The model barely noticed.'],
    ]) + (d.cache_hit_rate >= 0.8 ? ` And ${pct(d.cache_hit_rate)} of your context came from cache.` : ''),

    skills: d.skill_variety >= 10 ? pick(seed, 13, [
          `${d.skill_variety} skills on the belt. You stopped explaining things twice.`,
          `${d.skill_variety} different skills. That is a whole playbook, not a prompt.`,
        ])
      : d.top_skill && d.top_skill.calls >= 50 ? pick(seed, 13, [
          `${d.top_skill.calls.toLocaleString('en-US')} times. At this point it is muscle memory.`,
          'You found a move that works and you are not letting go.',
        ])
      : d.skill_calls >= 10 ? pick(seed, 13, [
          'Why type the instructions when a slash does it?',
          'Teach it once, call it forever.',
        ])
      : 'A first taste of skills. It gets addictive.',

    tools: !topTool ? 'No tools at all. Pure conversation.'
      : d.tool_mix.shell >= 0.4 ? pick(seed, 5, [
          'When in doubt, run it and find out.',
          'Your shell history is a novel in itself.',
        ])
      : d.tool_mix.explore >= 0.5 ? pick(seed, 5, [
          'Read ten files, change one line. The correct ratio.',
          'Measure twice, grep three times, edit once.',
        ])
      : d.tool_mix.edit >= 0.3 ? pick(seed, 5, [
          'Less reading, more writing. Bold strategy.',
          'You came here to change files and you did.',
        ])
      : pick(seed, 5, [
          `${topTool.name} carried the year. Give it a bonus.`,
          `If ${topTool.name} had an hourly rate, you’d be broke.`,
        ]),

    clock: h === null ? 'No clock data this year.'
      : h >= 22 || h < 5 ? pick(seed, 6, [
          'Sleep is a soft requirement, apparently.',
          'The night shift, staffed by you and a language model.',
        ])
      : h < 9 ? pick(seed, 6, [
          'Shipping before standup. Show-off.',
          'Up before the linters.',
        ])
      : h < 12 ? 'Peak brain hours, used correctly.'
      : h < 14 ? 'Lunch is for people without a backlog.'
      : h < 18 ? pick(seed, 6, [
          'The post-lunch push. Classic.',
          'Afternoon is when the real work happens.',
        ])
      : 'The “one last thing before I log off” hour.',

    streak: tier(d.longest_streak_days, [
      [30, 'A month without a day off. Your streak has a streak.'],
      [14, pick(seed, 7, [
        'Two weeks straight. Weekends were a suggestion.',
        'Duolingo owl energy, but for shipping.',
      ])],
      [5, 'A full working week, no gaps. Respectable.'],
      [0, 'You believe in rest days. Healthy.'],
    ]),

    projects: !topProject ? 'No projects this year.'
      : topProject.share >= 0.7 ? `${pct(topProject.share)} of your sessions. This is a committed relationship.`
      : d.project_count >= 10 ? pick(seed, 8, [
          `${d.project_count} projects. Focus is overrated anyway.`,
          `${d.project_count} repos open in your head at all times.`,
        ])
      : `${d.project_count} projects, one clear favorite.`,

    models: !topModel ? 'No model data this year.'
      : topModel.share >= 0.9 ? `${topModel.label} or nothing. You know what you like.`
      : d.models.length >= 3 ? 'A model for every mood.'
      : `${topModel.label} did the heavy lifting.`,

    agents: tier(d.agents.count, [
      [500, 'You do not write code. You run a small company.'],
      [50, pick(seed, 9, [
        'Delegation: the one management skill that compiles.',
        'A team of agents, and nobody asked for a 1:1.',
      ])],
      [1, 'A few helpers when things got busy.'],
      [0, 'Solo all year. No sub-agents were harmed.'],
    ]),

    marathon: !d.biggest_session ? 'No marathon this year.'
      : tier(d.biggest_session.messages, [
          [1000, 'That is not a session. That is a saga.'],
          [300, pick(seed, 10, [
            'Somewhere in there, the context window asked for mercy.',
            'One sitting. Bring snacks next time.',
          ])],
          [80, 'A proper deep-work block.'],
          [0, 'Short and to the point.'],
        ]),
  }
}

export function shareCaption(d: WrappedData): string {
  return [
    `My ${d.year} with Claude Code: rank ${d.mastery.rank} (${d.mastery.title}), ${d.archetype.name}`,
    `${d.sessions.toLocaleString('en-US')} sessions · ${compact(d.total_tokens)} tokens · ${d.longest_streak_days}-day streak`,
    '',
    'Get yours, it runs locally: npx cc-tap wrapped',
  ].join('\n')
}
