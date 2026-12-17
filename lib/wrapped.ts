import type { SessionMeta } from '@/types/claude'
import { isSyntheticModel, sessionCost } from '@/lib/pricing'
import { projectDisplayName, pluralize } from '@/lib/decode'
import { modelLabel } from '@/lib/model-label'
import { toolDisplayName } from '@/lib/tool-categories'

export type WrappedSession = Pick<
  SessionMeta,
  | 'project_path' | 'start_time' | 'user_message_count' | 'assistant_message_count'
  | 'tool_counts' | 'skill_counts' | 'cli_counts' | 'input_tokens' | 'output_tokens'
  | 'cache_creation_input_tokens' | 'cache_read_input_tokens'
  | 'message_hours' | 'user_message_timestamps' | 'model_usage' | 'agent_model_usage'
  | 'reported_cost' | 'agent_count' | 'uses_task_agent' | 'uses_mcp'
> & { has_compaction?: boolean }

export type ArchetypeId =
  | 'night-owl' | 'early-bird' | 'orchestrator' | 'weekend-warrior' | 'marathoner'
  | 'explorer' | 'builder' | 'shell-whisperer' | 'juggler' | 'loyalist'
  | 'spellcaster' | 'plugger' | 'deep-diver' | 'collector' | 'sommelier' | 'purist'
  | 'binger' | 'nine-to-fiver' | 'pair-programmer'

export interface Archetype {
  id: ArchetypeId
  name: string
  tagline: string
  proof: string
}

export type RankId = 'F' | 'E' | 'D' | 'C' | 'B' | 'A' | 'S' | 'SS' | 'SSS' | 'G'

export interface MasteryAxis {
  key: 'volume' | 'consistency' | 'delegation' | 'toolbox' | 'efficiency'
  label: string
  value: number
}

export interface Mastery {
  rank: RankId
  title: string
  line: string
  score: number
  axes: MasteryAxis[]
}

export interface WrappedData {
  year: number
  sessions: number
  messages: number
  active_days: number
  active_hours: number
  longest_streak_days: number
  first_day: string | null
  total_cost: number
  total_tokens: number
  input_tokens: number
  output_tokens: number
  cache_read_tokens: number
  cache_write_tokens: number
  cache_hit_rate: number
  project_count: number
  top_projects: Array<{ name: string; sessions: number; share: number }>
  tool_calls: number
  tool_variety: number
  top_tools: Array<{ name: string; calls: number; share: number }>
  tool_mix: { edit: number; explore: number; shell: number; agent: number; mcp: number }
  models: Array<{ label: string; share: number }>
  hours: number[]
  busiest_hour: number | null
  night_share: number
  morning_share: number
  weekend_share: number
  weekdays: number[]
  busiest_day: { date: string; messages: number } | null
  biggest_session: { messages: number; project: string; date: string } | null
  agents: { count: number; sessions: number }
  mcp_sessions: number
  skill_calls: number
  top_skill: { name: string; calls: number } | null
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

const isWeekday = (epoch: number) => {
  const dayOfWeek = (epoch + 4) % 7
  return dayOfWeek !== 0 && dayOfWeek !== 6
}

const previousWeekday = (epoch: number) => ((epoch + 4) % 7 === 1 ? epoch - 3 : epoch - 1)

export function longestWeekdayStreak(days: Iterable<string>): number {
  const weekdays = Array.from(new Set(Array.from(days, epochDay))).filter(isWeekday).sort((a, b) => a - b)
  let best = 0
  let run = 0
  let prev: number | null = null
  for (const d of weekdays) {
    run = prev !== null && prev === previousWeekday(d) ? run + 1 : 1
    best = Math.max(best, run)
    prev = d
  }
  return best
}

export function weekdaysBetween(from: string, to: string): number {
  let count = 0
  for (let d = epochDay(from); d <= epochDay(to); d++) if (isWeekday(d)) count++
  return count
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
  'spellcaster': 'The Spellcaster',
  'plugger': 'The Plugger',
  'deep-diver': 'The Deep Diver',
  'collector': 'The Collector',
  'sommelier': 'The Sommelier',
  'purist': 'The Purist',
  'binger': 'The Binger',
  'nine-to-fiver': 'The Nine-to-Fiver',
  'pair-programmer': 'The Pair Programmer',
}

interface ArchetypeCandidate extends Omit<Archetype, 'name'> {
  value: number
  bar: number
}

const ARCHETYPE_SCORE_CAP = 2
const MIN_SESSIONS_FOR_A_HABIT = 10

const candidateScore = (c: ArchetypeCandidate) => Math.min(c.value / c.bar, ARCHETYPE_SCORE_CAP)

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)

function pickArchetype(s: Stats): Archetype {
  const topShare = s.top_projects[0]?.share ?? 0
  const perSession = (n: number) => (s.sessions > 0 ? n / s.sessions : 0)
  const topModel = s.models[0]
  const thirdModelShare = s.models[2]?.share ?? 0
  const userMessages = sum(s.weekdays)
  const averageDayMessages = s.active_days > 0 ? userMessages / s.active_days : 0
  const busiestDayMultiple = averageDayMessages > 0 ? (s.busiest_day?.messages ?? 0) / averageDayMessages : 0
  const settled = (value: number) => (s.sessions >= MIN_SESSIONS_FOR_A_HABIT ? value : 0)
  const hourTotal = sum(s.hours)
  const officeShare = hourTotal > 0 ? sum(s.hours.slice(9, 18)) / hourTotal : 0
  const weekdayShare = userMessages > 0 ? 1 - s.weekend_share : 0
  const candidates: ArchetypeCandidate[] = [
    {
      id: 'night-owl', value: s.night_share, bar: 0.25,
      tagline: 'The best ideas show up after everyone logs off.',
      proof: `${pct(s.night_share)} of your messages landed between 10 PM and 5 AM`,
    },
    {
      id: 'early-bird', value: s.morning_share, bar: 0.25,
      tagline: 'First prompt before first coffee.',
      proof: `${pct(s.morning_share)} of your messages landed before 9 AM`,
    },
    {
      id: 'orchestrator',
      value: s.sessions > 0 ? s.agents.count / s.sessions : 0, bar: 1.5,
      tagline: 'Why do it yourself when a fleet can?',
      proof: `${s.agents.count.toLocaleString('en-US')} agents dispatched`,
    },
    {
      id: 'weekend-warrior', value: s.weekend_share, bar: 0.35,
      tagline: 'Saturdays are for side projects.',
      proof: `${pct(s.weekend_share)} of your activity happened on a weekend`,
    },
    {
      id: 'marathoner', value: s.longest_streak_days, bar: 21,
      tagline: 'Consistency is a superpower.',
      proof: `${s.longest_streak_days} days in a row without missing one`,
    },
    {
      id: 'explorer', value: s.tool_mix.explore, bar: 0.55,
      tagline: 'Read everything, then change one line.',
      proof: `${pct(s.tool_mix.explore)} of your tool calls were reading and searching`,
    },
    {
      id: 'builder', value: s.tool_mix.edit, bar: 0.3,
      tagline: 'Less talk, more diff.',
      proof: `${pct(s.tool_mix.edit)} of your tool calls wrote code`,
    },
    {
      id: 'shell-whisperer', value: s.tool_mix.shell, bar: 0.85,
      tagline: 'If it has a CLI, you ran it.',
      proof: `${pct(s.tool_mix.shell)} of your tool calls were shell commands`,
    },
    {
      id: 'juggler',
      value: topShare < 0.35 ? s.project_count : 0, bar: 12,
      tagline: 'One repo is never enough.',
      proof: `${s.project_count} projects, none of them the clear favorite`,
    },
    {
      id: 'loyalist',
      value: s.sessions >= 20 ? topShare : 0, bar: 0.7,
      tagline: 'One repo. All in.',
      proof: `${pct(topShare)} of your sessions went to ${s.top_projects[0]?.name ?? 'one project'}`,
    },
    {
      id: 'spellcaster', value: settled(perSession(s.skill_calls)), bar: 0.4,
      tagline: 'Why type a prompt when a slash will do?',
      proof: `${s.skill_calls.toLocaleString('en-US')} skill ${pluralize(s.skill_calls, 'call')} across ${s.skill_variety} ${pluralize(s.skill_variety, 'skill')}`,
    },
    {
      id: 'plugger', value: settled(perSession(s.mcp_sessions)), bar: 0.4,
      tagline: 'Everything is an MCP server if you try hard enough.',
      proof: `${pct(perSession(s.mcp_sessions))} of your sessions reached for an MCP server`,
    },
    {
      id: 'deep-diver', value: settled(perSession(s.compacted_sessions)), bar: 0.15,
      tagline: 'Hit the context wall. Kept digging.',
      proof: `${s.compacted_sessions.toLocaleString('en-US')} ${pluralize(s.compacted_sessions, 'session')} ran long enough to compact`,
    },
    {
      id: 'collector', value: s.tool_variety, bar: 50,
      tagline: 'Gotta call them all.',
      proof: `${s.tool_variety} different tools called`,
    },
    {
      id: 'sommelier',
      value: topModel && topModel.share < 0.6 ? thirdModelShare : 0, bar: 0.15,
      tagline: 'A model for every occasion.',
      proof: `Three models in rotation, and even the third took ${pct(thirdModelShare)} of your spend`,
    },
    {
      id: 'purist',
      value: s.sessions >= 20 ? topModel?.share ?? 0 : 0, bar: 0.9,
      tagline: 'One model. No notes.',
      proof: `${pct(topModel?.share ?? 0)} of your spend went to ${topModel?.label ?? 'one model'}`,
    },
    {
      id: 'binger',
      value: s.active_days >= 10 ? busiestDayMultiple : 0, bar: 8,
      tagline: 'Nothing for weeks, then everything at once.',
      proof: `Your busiest day did the work of ${Math.round(busiestDayMultiple)} ordinary ones`,
    },
    {
      id: 'nine-to-fiver', value: officeShare * weekdayShare, bar: 0.85,
      tagline: 'Laptop closed at 6. Respect.',
      proof: `${pct(officeShare)} of your messages landed between 9 AM and 6 PM, and ${pct(weekdayShare)} of your activity was on weekdays`,
    },
  ]
  const best = candidates.sort((a, b) => candidateScore(b) - candidateScore(a))[0]
  if (best && candidateScore(best) >= 1) {
    return { id: best.id, tagline: best.tagline, proof: best.proof, name: ARCHETYPE_NAMES[best.id] }
  }
  return {
    id: 'pair-programmer', name: ARCHETYPE_NAMES['pair-programmer'],
    tagline: 'A little of everything, always in good company.',
    proof: `${s.sessions.toLocaleString('en-US')} ${pluralize(s.sessions, 'session')}, no single habit running the show`,
  }
}

interface RankRow {
  floor: number
  rank: RankId
  title: string
  line: string
}

const RANK_TABLE: RankRow[] = [
  { floor: 100, rank: 'G', title: 'GOAT', line: 'Off the chart. Are you sure you are not the model?' },
  { floor: 97, rank: 'SSS', title: 'Legend', line: 'People will ask for your settings file. Do not give it to them.' },
  { floor: 92, rank: 'SS', title: 'Maestro', line: 'You do not use Claude Code. You conduct it.' },
  { floor: 85, rank: 'S', title: 'Virtuoso', line: 'Claude Code is an instrument and you play it.' },
  { floor: 72, rank: 'A', title: 'Expert', line: 'You know where every lever is, and you pull them.' },
  { floor: 58, rank: 'B', title: 'Power User', line: 'Well past the basics. The fun part starts here.' },
  { floor: 44, rank: 'C', title: 'Regular', line: 'A solid habit. A few tricks left to steal.' },
  { floor: 30, rank: 'D', title: 'Apprentice', line: 'You have the basics. Now let it off the leash.' },
  { floor: 0, rank: 'E', title: 'Tourist', line: 'You came, you prompted, you left.' },
]

const LOWEST_RANK = RANK_TABLE[RANK_TABLE.length - 1]

const REVEAL_START: Pick<RankRow, 'rank' | 'title'> = { rank: 'F', title: 'Hello, World' }

export const RANKS: RankId[] = [REVEAL_START.rank, ...RANK_TABLE.map(r => r.rank).reverse()]

export function wrappedSeason(now: Date): number | null {
  if (now.getMonth() === 11) return now.getFullYear()
  if (now.getMonth() === 0 && now.getDate() <= 15) return now.getFullYear() - 1
  return null
}

function rankRowForScore(score: number): RankRow {
  return RANK_TABLE.find(r => score >= r.floor) ?? LOWEST_RANK
}

export function rankForScore(score: number): RankId {
  return rankRowForScore(score).rank
}

export function rankTitle(rank: RankId): string {
  if (rank === REVEAL_START.rank) return REVEAL_START.title
  return RANK_TABLE.find(r => r.rank === rank)?.title ?? ''
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, Number.isFinite(x) ? x : 0))

const BARS = {
  sessions: 5000,
  weekdayStreakDays: 60,
  calendarStreakDays: 30,
  activeWeekdayShare: 0.9,
  shortestGradedSpanWeekdays: 20,
  fullHistoryWeekdays: 60,
  shortHistoryCeiling: 0.8,
  agentSessionShare: 0.35,
  agents: 5000,
  instruments: 350,
  activeHours: 3000,
  cachedContextShare: { none: 0.75, full: 0.99 },
}

const CLI_PROGRAM_MIN_SESSIONS = 3

const rootScale = (count: number, fullAt: number) => clamp01(Math.sqrt(count / fullAt))

const logScale = (count: number, fullAt: number) => clamp01(Math.log10(count + 1) / Math.log10(fullAt))

function gradeConsistency(sortedDays: string[], periodEnd: string): number {
  if (sortedDays.length === 0) return 0
  const history = weekdaysBetween(sortedDays[0], periodEnd)
  const span = Math.max(BARS.shortestGradedSpanWeekdays, history)
  const weekdayStreak = longestWeekdayStreak(sortedDays) / Math.min(BARS.weekdayStreakDays, span)
  const calendarStreak = longestStreak(sortedDays) / BARS.calendarStreakDays
  const coverage = sortedDays.length / (BARS.activeWeekdayShare * span)
  const habit = 0.45 * clamp01(weekdayStreak) + 0.45 * clamp01(coverage) + 0.1 * clamp01(calendarStreak)
  const shortHistoryDiscount = BARS.shortHistoryCeiling + (1 - BARS.shortHistoryCeiling) * clamp01(history / BARS.fullHistoryWeekdays)
  return habit * shortHistoryDiscount
}

function gradeEfficiency(s: Stats): number {
  const context = s.input_tokens + s.cache_read_tokens + s.cache_write_tokens
  if (context === 0) return 0
  const { none, full } = BARS.cachedContextShare
  return clamp01((s.cache_read_tokens / context - none) / (full - none))
}

function periodEnd(year: number, now: Date): string {
  const today = now.toISOString().slice(0, 10)
  const lastDay = `${year}-12-31`
  return today < lastDay ? today : lastDay
}

function countInstruments(tools: Iterable<string>, skills: Iterable<string>, cliPrograms: Iterable<string>): number {
  const instruments = new Set<string>()
  for (const tool of tools) instruments.add(tool.startsWith('mcp__') ? `mcp:${tool.split('__')[1]}` : `tool:${tool}`)
  for (const skill of skills) instruments.add(`skill:${skill}`)
  for (const program of cliPrograms) instruments.add(`cli:${program}`)
  return instruments.size
}

function gradeMastery(s: Stats, consistency: number, instruments: number): Mastery {
  const n = Math.max(1, s.sessions)
  const axes: MasteryAxis[] = [
    {
      key: 'volume', label: 'Volume',
      value: 0.5 * logScale(s.sessions, BARS.sessions) + 0.5 * logScale(s.active_hours, BARS.activeHours),
    },
    { key: 'consistency', label: 'Consistency', value: consistency },
    {
      key: 'delegation', label: 'Delegation',
      value: 0.6 * clamp01((s.agents.sessions / n) / BARS.agentSessionShare) + 0.4 * logScale(s.agents.count, BARS.agents),
    },
    { key: 'toolbox', label: 'Toolbox', value: rootScale(instruments, BARS.instruments) },
    { key: 'efficiency', label: 'Efficiency', value: gradeEfficiency(s) },
  ]
  const score = Math.round((axes.reduce((a, x) => a + x.value, 0) / axes.length) * 100)
  const row = rankRowForScore(score)
  return { rank: row.rank, title: row.title, line: row.line, score, axes }
}

export function buildWrapped(all: WrappedSession[], year: number, now: Date = new Date()): WrappedData {
  const sessions = all.filter(s => s.start_time && s.start_time.startsWith(String(year)))

  const sessionDays: string[] = []
  const projects = new Map<string, number>()
  const tools = new Map<string, number>()
  const skills = new Map<string, number>()
  const cliProgramSessions = new Map<string, number>()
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
    for (const program of Object.keys(s.cli_counts ?? {})) bump(cliProgramSessions, program)
    for (const [model, usage] of Object.entries(s.model_usage ?? {})) {
      if (isSyntheticModel(model)) continue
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
  const context = inputTok + cacheRead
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
  const consistency = gradeConsistency(sortedDays, periodEnd(year, now))
  const habitualCliPrograms = Array.from(cliProgramSessions).filter(([, n]) => n >= CLI_PROGRAM_MIN_SESSIONS).map(([program]) => program)
  const instruments = countInstruments(tools.keys(), skills.keys(), habitualCliPrograms)
  return { ...stats, archetype: pickArchetype(stats), mastery: gradeMastery(stats, consistency, instruments) }
}

function seedOf(d: WrappedData): number {
  return (d.year * 31 + d.sessions * 17 + d.messages * 7 + d.tool_calls) >>> 0
}

function skillName(raw: string): string {
  return raw.split(':').pop() || raw
}

function pick(seed: number, salt: number, lines: string[]): string {
  return lines[(seed + salt * 2654435761) % lines.length >>> 0] ?? lines[0]
}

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
          `${novels.toLocaleString('en-US')} novels’ worth of output. Mostly diffs. Some “You’re absolutely right!”`,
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
    `${d.sessions.toLocaleString('en-US')} ${pluralize(d.sessions, 'session')} · ${compact(d.total_tokens)} tokens · ${d.longest_streak_days}-day streak`,
    '',
    'Get yours, it runs locally: npx cc-tap wrapped',
  ].join('\n')
}
