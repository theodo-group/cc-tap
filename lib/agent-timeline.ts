import path from 'path'
import { stat } from 'fs/promises'
import type { AgentOutcome, AgentRun, AgentTimeline, AgentWorkflowMembership, ContextEvent, WorkflowAgentState, WorkflowPhase, WorkflowRun } from '@/types/claude'
import { ledgerCost } from '@/lib/session-ledger'
import { mapPool } from '@/lib/jsonl'
import {
  emptyUsage, readLines, scanFile, scanTranscript,
  type LaunchInfo, type Notification, type TranscriptScan, type WorkflowLaunchInfo, type WorkflowLaunchResult,
} from '@/lib/transcript-scan'
import type { TranscriptLine } from '@/lib/transcript-line'
import {
  WORKFLOW_RUN_ID_RE, listSubagentFiles, listWorkflowRecordIds, listWorkflowRunDirs, readAgentMeta,
  workflowRecordPath, workflowRunDir, type AgentMeta,
} from '@/lib/subagent-files'
import {
  journalByAgent, normalizeAgentState, outcomeForState, parseWorkflowLaunchText, progressAgents, readWorkflowJournal,
  readWorkflowRecord, recordPhases, recordStatus, stateFromJournal, summarizeRecord,
  type JournalEntry, type JournalFacts, type WorkflowProgressAgent, type WorkflowRecordSummary,
} from '@/lib/workflow-runs'
import { transcriptModelId } from '@/lib/reported-cost'

export const RUNNING_WINDOW_MS = 2 * 60_000


export interface Rewind {
  timestamp: string
  uuid: string
  rewound_to_uuid: string
  discarded_uuids: string[]
}

/**
 * A rewind leaves no marker in the log. It shows up as a fork: a message whose
 * parentUuid points to an earlier message instead of the previous one. Every
 * message between that parent and the fork was discarded.
 */
export function findRewinds(lines: TranscriptLine[]): Rewind[] {
  const out: Rewind[] = []
  const indexByUuid = new Map<string, number>()
  const messages: TranscriptLine[] = []
  let prev: string | undefined
  for (const l of lines) {
    if (l.type !== 'user' && l.type !== 'assistant') continue
    const uuid: string | undefined = l.uuid
    const parent: string | undefined = l.parentUuid ?? undefined
    // Tool results are parented to their own tool call. When several calls run
    // in parallel, the results fan out from the same message: not a rewind.
    const content = l.message?.content
    const isToolResult = Array.isArray(content) && content.some(c => c?.type === 'tool_result')
    if (!isToolResult && prev && parent && parent !== prev && indexByUuid.has(parent)) {
      const from = indexByUuid.get(parent)! + 1
      out.push({
        timestamp: l.timestamp ?? '',
        uuid: uuid ?? '',
        rewound_to_uuid: parent,
        discarded_uuids: messages.slice(from).map(m => m.uuid).filter((u): u is string => !!u),
      })
      messages.length = from
    }
    if (uuid) { indexByUuid.set(uuid, messages.length); messages.push(l) }
    prev = uuid
  }
  return out
}

const CLEAR_RE = /<command-name>\/clear<\/command-name>/

export function findContextEvents(lines: TranscriptLine[]): ContextEvent[] {
  const events: ContextEvent[] = []
  for (const l of lines) {
    if (l.type === 'system' && l.subtype === 'compact_boundary') {
      const m = l.compactMetadata ?? {}
      events.push({
        type: 'compact', timestamp: l.timestamp ?? '', uuid: l.uuid ?? '',
        trigger: m.trigger ?? 'auto', pre_tokens: m.preTokens, post_tokens: m.postTokens, duration_ms: m.durationMs,
      })
      continue
    }
    if (l.type === 'user') {
      const c = l.message?.content
      const text = typeof c === 'string' ? c : Array.isArray(c) ? c.map(x => x.text ?? '').join('') : ''
      if (CLEAR_RE.test(text)) events.push({ type: 'clear', timestamp: l.timestamp ?? '', uuid: l.uuid ?? '' })
    }
  }
  for (const r of findRewinds(lines)) {
    events.push({ type: 'rewind', timestamp: r.timestamp, uuid: r.uuid, rewound_to_uuid: r.rewound_to_uuid, discarded_turns: r.discarded_uuids.length })
  }
  return events.sort((a, b) => a.timestamp.localeCompare(b.timestamp))
}


export function resolveOutcome(
  agentId: string,
  notifications: Notification[],
  stops: Set<string>,
  lastActivity: string | undefined,
  now: number,
): AgentOutcome {
  const own = notifications.filter(n => n.taskId === agentId).sort((a, b) => a.timestamp.localeCompare(b.timestamp))
  const last = own[own.length - 1]
  if (last) {
    if (last.status === 'completed') return 'completed'
    if (last.status === 'failed') return 'failed'
    if (last.status === 'killed') return 'killed'
  }
  if (stops.has(agentId)) return 'killed'
  if (lastActivity && now - new Date(lastActivity).getTime() < RUNNING_WINDOW_MS) return 'running'
  return 'unknown'
}

export interface WorkflowRunInput {
  runId: string
  record?: WorkflowRecordSummary
  journal: JournalEntry[]
  journalMtime?: string
}

export interface AgentFacts {
  first?: string
  last?: string
  lastActivity?: string
}

export interface BuildWorkflowRunsArgs {
  agents: readonly Readonly<AgentRun>[]
  facts: Map<string, AgentFacts>
  orchestrator: Pick<TranscriptScan, 'first' | 'workflowLaunches' | 'workflowResults'>
  notifications: Notification[]
  stops: Set<string>
  runs: WorkflowRunInput[]
  now: number
}

const iso = (ms: number | undefined): string | undefined => (typeof ms === 'number' && Number.isFinite(ms) ? new Date(ms).toISOString() : undefined)
const maxIso = (xs: Array<string | undefined>): string | undefined => xs.filter((x): x is string => !!x).sort().pop()
const minIso = (xs: Array<string | undefined>): string | undefined => xs.filter((x): x is string => !!x).sort()[0]

function span(start: string, end: string): Pick<AgentRun, 'start' | 'end' | 'duration_ms'> {
  return { start, end, duration_ms: Math.max(0, new Date(end).getTime() - new Date(start).getTime()) }
}

type WorkflowAgentRun = AgentRun & { workflow: AgentWorkflowMembership }

function progressMembership(runId: string, p: WorkflowProgressAgent, state: WorkflowAgentState, phase: string | undefined): AgentWorkflowMembership {
  return {
    id: runId,
    index: p.index,
    phase,
    phase_number: p.phaseIndex,
    state,
    error: p.error,
    attempt: p.attempt,
    attempt_reason: p.lastAttemptReason,
    tool_calls: p.toolCalls,
    result_preview: p.resultPreview?.slice(0, 500),
  }
}

function overlayProgress(row: Readonly<WorkflowAgentRun>, p: WorkflowProgressAgent, state: WorkflowAgentState, runStatus: AgentOutcome, facts: AgentFacts | undefined, now: number): WorkflowAgentRun {
  const outcome = outcomeForState(state, runStatus)
  const start = facts?.first ?? iso(p.startedAt ?? p.queuedAt) ?? row.start
  const end = outcome === 'running' ? new Date(now).toISOString() : facts?.last ?? iso(p.lastProgressAt) ?? start
  return {
    ...row,
    workflow: progressMembership(row.workflow.id, p, state, row.workflow.phase ?? p.phaseTitle),
    queued_at: iso(p.queuedAt),
    description: row.description === row.id && p.label ? p.label : row.description,
    model: row.model || transcriptModelId(p.model ?? '') || undefined,
    prompt: row.prompt || (p.promptPreview ?? ''),
    outcome,
    ...span(start, end),
  }
}

function synthesizeRow(runId: string, p: WorkflowProgressAgent, state: WorkflowAgentState, runStatus: AgentOutcome, fallbackStart: string, now: number): WorkflowAgentRun {
  const outcome = outcomeForState(state, runStatus)
  const start = iso(p.startedAt ?? p.queuedAt) ?? fallbackStart
  const end = outcome === 'running' ? new Date(now).toISOString() : iso(p.lastProgressAt) ?? start
  return {
    id: p.agentId ?? `${runId}#${p.index}`,
    parent_id: null,
    depth: 1,
    description: p.label ?? `agent ${p.index}`,
    agent_type: p.agentType ?? 'workflow-subagent',
    model: transcriptModelId(p.model ?? '') || undefined,
    prompt: p.promptPreview ?? '',
    ...span(start, end),
    turns: 0,
    usage: emptyUsage(),
    estimated_cost: 0,
    outcome,
    continued_at: [],
    children_count: 0,
    workflow: progressMembership(runId, p, state, p.phaseTitle),
    queued_at: iso(p.queuedAt),
    has_transcript: false,
  }
}

function journalState(j: JournalFacts | undefined, outcome: AgentOutcome): WorkflowAgentState {
  if (j && (j.done || j.failed)) return stateFromJournal(j)
  if (outcome === 'running') return 'running'
  return j ? stateFromJournal(j) : 'queued'
}

function overlayJournal(row: Readonly<WorkflowAgentRun>, j: JournalFacts | undefined, runStatus: AgentOutcome, facts: AgentFacts | undefined, now: number): WorkflowAgentRun {
  const state = journalState(j, row.outcome)
  const outcome = outcomeForState(state, runStatus)
  return {
    ...row,
    workflow: { ...row.workflow, state, phase: row.workflow.phase ?? j?.phase },
    description: row.description === row.id && j?.label ? j.label : row.description,
    outcome,
    ...span(row.start, outcome === 'running' ? new Date(now).toISOString() : facts?.last ?? row.start),
  }
}

interface RunLaunch {
  toolUseId: string
  result: WorkflowLaunchResult
  launch?: WorkflowLaunchInfo
}

type OrchestratorScan = BuildWorkflowRunsArgs['orchestrator']

const launchTimestamp = (l: RunLaunch | undefined): string | undefined => l?.launch?.timestamp ?? l?.result.timestamp

function launchesForRun(orchestrator: OrchestratorScan, runId: string): RunLaunch[] {
  return [...orchestrator.workflowResults]
    .filter(([, r]) => r.run_id === runId)
    .map(([toolUseId, result]) => ({ toolUseId, result, launch: orchestrator.workflowLaunches.get(toolUseId) }))
    .sort((a, b) => (a.launch?.timestamp ?? a.result.timestamp).localeCompare(b.launch?.timestamp ?? b.result.timestamp))
}

function taskIdsForRun(launches: RunLaunch[], record: WorkflowRecordSummary | undefined): string[] {
  const taskIds = launches.map(l => l.result.task_id).filter((t): t is string => !!t)
  if (record?.taskId && !taskIds.includes(record.taskId)) taskIds.unshift(record.taskId)
  return taskIds
}

function resolveRunStatus(
  record: WorkflowRecordSummary | undefined,
  taskIds: string[],
  lastActivity: string | undefined,
  notifications: Notification[],
  stops: Set<string>,
  now: number,
): AgentOutcome {
  const latestTaskId = taskIds[taskIds.length - 1]
  const fromRecord = recordStatus(record?.status)
  const recordIsLatestAttempt = !latestTaskId || !record?.taskId || record.taskId === latestTaskId
  if (fromRecord && recordIsLatestAttempt) return fromRecord
  const status: AgentOutcome = latestTaskId
    ? resolveOutcome(latestTaskId, notifications, stops, lastActivity, now)
    : lastActivity && now - new Date(lastActivity).getTime() < RUNNING_WINDOW_MS ? 'running' : 'unknown'
  return status === 'unknown' && fromRecord ? fromRecord : status
}

function reconcileRunAgents(
  run: WorkflowRunInput,
  rows: readonly Readonly<WorkflowAgentRun>[],
  status: AgentOutcome,
  facts: Map<string, AgentFacts>,
  fallbackStart: string,
  now: number,
): { rows: WorkflowAgentRun[]; extras: WorkflowAgentRun[] } {
  const reconciled: WorkflowAgentRun[] = [...rows]
  const indexById = new Map(rows.map((r, i) => [r.id, i]))
  const fromProgress = new Set<string>()
  const extras: WorkflowAgentRun[] = []
  for (const p of progressAgents(run.record)) {
    const state = normalizeAgentState(p)
    const i = p.agentId ? indexById.get(p.agentId) : undefined
    if (i === undefined) {
      extras.push(synthesizeRow(run.runId, p, state, status, fallbackStart, now))
      continue
    }
    reconciled[i] = overlayProgress(reconciled[i], p, state, status, facts.get(reconciled[i].id), now)
    fromProgress.add(reconciled[i].id)
  }

  const journal = journalByAgent(run.journal)
  return {
    rows: reconciled.map(row => fromProgress.has(row.id) || row.has_transcript === false
      ? row
      : overlayJournal(row, journal.get(row.id), status, facts.get(row.id), now)),
    extras,
  }
}

function runPhases(record: WorkflowRecordSummary | undefined, rows: WorkflowAgentRun[]): WorkflowPhase[] {
  const fromRecord = recordPhases(record)
  if (fromRecord.length > 0) return fromRecord
  const titles: string[] = []
  for (const r of [...rows].sort((a, b) => a.start.localeCompare(b.start))) {
    if (r.workflow.phase && !titles.includes(r.workflow.phase)) titles.push(r.workflow.phase)
  }
  return titles.map((title, i) => ({ number: i + 1, title }))
}

function withPhaseNumber(rows: WorkflowAgentRun[], phases: WorkflowPhase[]): WorkflowAgentRun[] {
  const phaseNumber = new Map(phases.map(p => [p.title, p.number]))
  return rows.map(r => r.workflow.phase_number === undefined && r.workflow.phase
    ? { ...r, workflow: { ...r.workflow, phase_number: phaseNumber.get(r.workflow.phase) } }
    : r)
}

function runSpan(
  run: WorkflowRunInput,
  launches: RunLaunch[],
  taskIds: string[],
  status: AgentOutcome,
  rows: AgentRun[],
  orchestrator: OrchestratorScan,
  notifications: Notification[],
  now: number,
): Pick<WorkflowRun, 'start' | 'end' | 'duration_ms'> {
  const start = minIso([launchTimestamp(launches[0]), iso(run.record?.startedOrResumedAtMs), ...rows.map(r => r.start)]) ?? orchestrator.first ?? ''
  const notified = notifications.filter(n => taskIds.includes(n.taskId)).map(n => n.timestamp)
  const end = status === 'running'
    ? new Date(now).toISOString()
    : maxIso([run.record?.endedAt, ...notified, ...rows.map(r => r.end)]) ?? start
  return span(start, end)
}

function runName(run: WorkflowRunInput, launches: RunLaunch[], scriptPath: string | undefined): string {
  return run.record?.workflowName
    ?? launches.map(l => l.result.name).find(Boolean)
    ?? launches.map(l => l.launch?.name).find(Boolean)
    ?? (scriptPath ? path.basename(scriptPath).replace(/\.[cm]?js$/, '') : undefined)
    ?? run.runId
}

function stateCounts(rows: WorkflowAgentRun[]): Pick<WorkflowRun, 'done_count' | 'error_count' | 'blocked_count' | 'running_count' | 'queued_count'> {
  const states = rows.map(r => r.workflow.state)
  const count = (...xs: WorkflowAgentState[]) => states.filter(s => s && xs.includes(s)).length
  return {
    done_count: count('done', 'cached'),
    error_count: count('error', 'blocked'),
    blocked_count: count('blocked'),
    running_count: count('running'),
    queued_count: count('queued'),
  }
}

function buildWorkflowRun(
  args: BuildWorkflowRunsArgs,
  run: WorkflowRunInput,
  transcriptRows: readonly Readonly<WorkflowAgentRun>[],
): { workflow: WorkflowRun; rows: WorkflowAgentRun[]; extras: WorkflowAgentRun[] } {
  const { facts, orchestrator, notifications, stops, now } = args
  const { runId, record } = run
  const launches = launchesForRun(orchestrator, runId)
  const taskIds = taskIdsForRun(launches, record)
  const lastActivity = maxIso([...transcriptRows.map(r => facts.get(r.id)?.lastActivity), run.journalMtime])
  const status = resolveRunStatus(record, taskIds, lastActivity, notifications, stops, now)
  const fallbackStart = launchTimestamp(launches[0]) ?? iso(record?.startedOrResumedAtMs) ?? orchestrator.first ?? ''

  const reconciled = reconcileRunAgents(run, transcriptRows, status, facts, fallbackStart, now)
  const phases = runPhases(record, [...reconciled.rows, ...reconciled.extras])
  const rows = withPhaseNumber(reconciled.rows, phases)
  const extras = withPhaseNumber(reconciled.extras, phases)
  const allRows = [...rows, ...extras]

  const firstLaunch = launches[0]
  const scriptPath = record?.scriptPath ?? firstLaunch?.result.script_path ?? firstLaunch?.launch?.script_path
  const workflow: WorkflowRun = {
    id: runId,
    name: runName(run, launches, scriptPath),
    summary: record?.summary ?? launches.map(l => l.result.summary).find(Boolean),
    status,
    task_ids: taskIds,
    attempts: Math.max(1, taskIds.length),
    resumed: taskIds.length > 1 || launches.some(l => !!l.launch?.resume_from_run_id),
    launch_tool_use_id: firstLaunch?.toolUseId,
    launch_turn_uuid: firstLaunch?.launch?.assistant_uuid || undefined,
    ...runSpan(run, launches, taskIds, status, allRows, orchestrator, notifications, now),
    phases,
    agent_count: allRows.length,
    ...stateCounts(allRows),
    total_tokens: record?.totalTokens,
    total_tool_calls: record?.totalToolCalls,
    estimated_cost: allRows.reduce((s, r) => s + r.estimated_cost, 0),
    error: record?.error,
    script_path: scriptPath,
    default_model: record?.defaultModel,
    has_record: !!record,
  }
  return { workflow, rows, extras }
}

export function buildWorkflowRuns(args: BuildWorkflowRunsArgs): { workflows: WorkflowRun[]; agents: AgentRun[] } {
  const agents: AgentRun[] = [...args.agents]
  const extraAgents: AgentRun[] = []
  const workflows: WorkflowRun[] = []
  for (const run of args.runs) {
    const isMember = (a: AgentRun): a is WorkflowAgentRun => a.workflow?.id === run.runId
    const indices = agents.flatMap((a, i) => (isMember(a) ? [i] : []))
    const { workflow, rows, extras } = buildWorkflowRun(args, run, agents.filter(isMember))
    indices.forEach((agentIndex, k) => { agents[agentIndex] = rows[k] })
    extraAgents.push(...extras)
    workflows.push(workflow)
  }
  workflows.sort((a, b) => a.start.localeCompare(b.start))
  return { workflows, agents: [...agents, ...extraAgents] }
}

async function loadWorkflowInputs(jsonlPath: string, sessionId: string, orchestrator: TranscriptScan): Promise<WorkflowRunInput[]> {
  const ids = new Set<string>([
    ...await listWorkflowRunDirs(jsonlPath, sessionId),
    ...await listWorkflowRecordIds(jsonlPath, sessionId),
    ...[...orchestrator.workflowResults.values()].map(r => r.run_id),
  ])
  const out: WorkflowRunInput[] = []
  for (const runId of ids) {
    if (!WORKFLOW_RUN_ID_RE.test(runId)) continue
    const record = await readWorkflowRecord(workflowRecordPath(jsonlPath, sessionId, runId))
    const runDir = workflowRunDir(jsonlPath, sessionId, runId)
    const journal = await readWorkflowJournal(runDir)
    let journalMtime: string | undefined
    try { journalMtime = (await stat(path.join(runDir, 'journal.jsonl'))).mtime.toISOString() } catch {}
    out.push({ runId, record: record ? summarizeRecord(record) : undefined, journal, journalMtime })
  }
  return out
}

export async function parseAgentTimeline(
  jsonlPath: string,
  sessionId: string,
  now: number = Date.now(),
): Promise<AgentTimeline> {
  const orchestratorLines = await readLines(jsonlPath)
  const orchestrator = scanTranscript(orchestratorLines)

  const files = await listSubagentFiles(jsonlPath, sessionId)

  interface Raw { id: string; meta: AgentMeta; scan: TranscriptScan; mtime?: string; workflowId?: string }
  const raws: Raw[] = await mapPool(files, 8, async f => {
    const meta = await readAgentMeta(f.meta)
    const { scan, mtime } = await scanFile(f.jsonl)
    return { id: f.id, meta, scan, mtime, workflowId: f.workflowId }
  })

  const notifications = [...orchestrator.notifications, ...raws.flatMap(r => r.scan.notifications)]
  const stops = new Set<string>(orchestrator.stoppedTaskIds)
  const continuedAt = new Map<string, string[]>(orchestrator.sendMessageTimesByTarget)
  const launchesByToolUse = new Map<string, { info: LaunchInfo; parentId: string | null }>()
  for (const [id, info] of orchestrator.launches) launchesByToolUse.set(id, { info, parentId: null })
  for (const r of raws) {
    for (const s of r.scan.stoppedTaskIds) stops.add(s)
    for (const [to, list] of r.scan.sendMessageTimesByTarget) continuedAt.set(to, [...(continuedAt.get(to) ?? []), ...list])
    for (const [id, info] of r.scan.launches) launchesByToolUse.set(id, { info, parentId: r.id })
  }

  const transcriptAgents: AgentRun[] = []
  const facts = new Map<string, AgentFacts>()
  for (const r of raws) {
    const launch = r.meta.toolUseId ? launchesByToolUse.get(r.meta.toolUseId) : undefined
    const start = r.scan.first ?? launch?.info.timestamp ?? orchestrator.first ?? ''
    const end = r.scan.last ?? start
    const model = r.meta.model ?? launch?.info.model ?? r.scan.model
    const lastActivity = [r.scan.last, r.mtime].filter(Boolean).sort().pop()
    const outcome = resolveOutcome(r.id, notifications, stops, lastActivity, now)
    const durationEnd = outcome === 'running' ? new Date(now).toISOString() : end
    facts.set(r.id, { first: r.scan.first, last: r.scan.last, lastActivity })
    transcriptAgents.push({
      id: r.id,
      parent_id: launch?.parentId ?? null,
      depth: r.meta.spawnDepth ?? (launch?.parentId ? 2 : 1),
      description: r.meta.description ?? launch?.info.description ?? r.id,
      agent_type: r.meta.agentType ?? launch?.info.subagent_type ?? 'general-purpose',
      model,
      prompt: launch?.info.prompt ?? '',
      start,
      end: durationEnd,
      duration_ms: Math.max(0, new Date(durationEnd).getTime() - new Date(start).getTime()),
      turns: r.scan.assistantCount,
      usage: r.scan.usage,
      estimated_cost: ledgerCost(r.scan.ledger, r.scan.model ?? model ?? orchestrator.model ?? ''),
      outcome,
      continued_at: (continuedAt.get(r.id) ?? []).sort(),
      launch_tool_use_id: r.meta.toolUseId,
      launch_turn_uuid: launch && launch.parentId === null ? launch.info.assistant_uuid : undefined,
      children_count: 0,
      ...(r.workflowId ? { workflow: { id: r.workflowId, phase: r.meta.workflowPhase }, has_transcript: true } : {}),
    })
  }

  const runs = await loadWorkflowInputs(jsonlPath, sessionId, orchestrator)
  const { workflows, agents } = buildWorkflowRuns({ agents: transcriptAgents, facts, orchestrator, notifications, stops, runs, now })

  const byId = new Map(agents.map(a => [a.id, a]))
  for (const a of agents) {
    if (a.parent_id && byId.has(a.parent_id)) byId.get(a.parent_id)!.children_count++
    else if (a.parent_id) a.parent_id = null
  }
  agents.sort((a, b) => a.start.localeCompare(b.start))

  const allTimes = [orchestrator.first, orchestrator.last, ...agents.flatMap(a => [a.start, a.end]), ...workflows.flatMap(w => [w.start, w.end])]
    .filter((t): t is string => !!t).sort()

  return {
    session_id: sessionId,
    start: allTimes[0] ?? '',
    end: allTimes[allTimes.length - 1] ?? '',
    orchestrator: {
      busy: orchestrator.busy.sort((a, b) => a.start.localeCompare(b.start)),
      prompts: orchestrator.prompts,
    },
    agents,
    workflows,
    context_events: findContextEvents(orchestratorLines),
  }
}
