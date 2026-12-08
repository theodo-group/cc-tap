import path from 'path'
import { readFile } from 'fs/promises'
import type { AgentOutcome, CappedText, WorkflowAgentState, WorkflowPhase } from '@/types/claude'
import { readJSONLLines } from '@/lib/jsonl'

export interface WorkflowProgressPhase {
  type: 'workflow_phase'
  index: number
  title: string
}

export interface WorkflowProgressAgent {
  type: 'workflow_agent'
  index: number
  label?: string
  phaseIndex?: number
  phaseTitle?: string
  agentId?: string
  agentType?: string
  model?: string
  state?: 'start' | 'progress' | 'done' | 'error'
  startedAt?: number
  queuedAt?: number
  lastProgressAt?: number
  attempt?: number
  lastAttemptReason?: string
  lastToolName?: string
  lastToolSummary?: string
  promptPreview?: string
  promptFramed?: boolean
  tokens?: number
  toolCalls?: number
  durationMs?: number
  resultPreview?: string
  error?: string
  blocked?: boolean
  cached?: boolean
}

export type WorkflowProgressEntry = WorkflowProgressAgent | WorkflowProgressPhase | { type: string }

interface WorkflowRecordFile {
  runId?: string
  timestamp?: string
  taskId?: string
  script?: string
  scriptPath?: string
  args?: unknown
  result?: unknown
  agentCount?: number
  logs?: string[]
  durationMs?: number
  error?: string
  summary?: string
  workflowName?: string
  status?: 'completed' | 'failed' | 'killed'
  startTime?: number
  phases?: Array<{ title: string; detail?: string }>
  defaultModel?: string
  workflowProgress?: WorkflowProgressEntry[]
  totalTokens?: number
  totalToolCalls?: number
}

export type WorkflowRecord = Omit<WorkflowRecordFile, 'timestamp' | 'startTime'> & {
  endedAt?: string
  startedOrResumedAtMs?: number
}

function fromRecordFile({ timestamp, startTime, ...rest }: WorkflowRecordFile): WorkflowRecord {
  return { ...rest, endedAt: timestamp, startedOrResumedAtMs: startTime }
}

export type WorkflowRecordSummary = Omit<WorkflowRecord, 'script' | 'result' | 'args' | 'logs'>

export interface JournalEntry {
  type: string
  key?: string
  agentId?: string
  label?: string
  phase?: string
  result?: unknown
}

export interface JournalFacts {
  label?: string
  phase?: string
  started: boolean
  done: boolean
  failed: boolean
}

export async function readWorkflowRecord(recordPath: string): Promise<WorkflowRecord | null> {
  try {
    const parsed = JSON.parse(await readFile(recordPath, 'utf-8'))
    return parsed && typeof parsed === 'object' ? fromRecordFile(parsed as WorkflowRecordFile) : null
  } catch { return null }
}

export function summarizeRecord(r: WorkflowRecord): WorkflowRecordSummary {
  const { script, result, args, logs, ...rest } = r
  return rest
}

export async function readWorkflowJournal(runDir: string): Promise<JournalEntry[]> {
  const out: JournalEntry[] = []
  await readJSONLLines(path.join(runDir, 'journal.jsonl'), l => {
    if (typeof l.type === 'string') out.push(l as unknown as JournalEntry)
  })
  return out
}

export function journalByAgent(entries: JournalEntry[]): Map<string, JournalFacts> {
  const out = new Map<string, JournalFacts>()
  for (const e of entries) {
    if (!e.agentId) continue
    const f = out.get(e.agentId) ?? { started: false, done: false, failed: false }
    if (e.type === 'started') { f.started = true; f.label = f.label ?? e.label; f.phase = f.phase ?? e.phase }
    else if (e.type === 'result') f.done = true
    else if (e.type === 'failed') f.failed = true
    out.set(e.agentId, f)
  }
  return out
}

export function progressAgents(r?: WorkflowRecordSummary): WorkflowProgressAgent[] {
  return (r?.workflowProgress ?? []).filter((e): e is WorkflowProgressAgent => e.type === 'workflow_agent')
}

export function recordPhases(r?: WorkflowRecordSummary): WorkflowPhase[] {
  if (!r) return []
  const declared = r.phases ?? []
  const fromProgress = (r.workflowProgress ?? [])
    .filter((e): e is WorkflowProgressPhase => e.type === 'workflow_phase' && typeof (e as WorkflowProgressPhase).index === 'number')
  const out: WorkflowPhase[] = fromProgress.length > 0
    ? fromProgress.map(p => ({ number: p.index, title: p.title, detail: declared.find(d => d.title === p.title)?.detail }))
    : declared.map((d, i) => ({ number: i + 1, title: d.title, detail: d.detail }))
  return out
    .map(p => (p.detail === undefined ? { number: p.number, title: p.title } : p))
    .sort((a, b) => a.number - b.number)
}

export function normalizeAgentState(p: WorkflowProgressAgent): WorkflowAgentState {
  if (p.blocked) return 'blocked'
  if (p.cached) return 'cached'
  switch (p.state) {
    case 'done': return 'done'
    case 'error': return 'error'
    case 'progress': return 'running'
    case 'start': return 'queued'
    default: return p.startedAt ? 'running' : 'queued'
  }
}

export function stateFromJournal(j: JournalFacts): WorkflowAgentState {
  if (j.done) return 'done'
  if (j.failed) return 'error'
  if (j.started) return 'running'
  return 'queued'
}

export function outcomeForState(state: WorkflowAgentState, runStatus: AgentOutcome): AgentOutcome {
  switch (state) {
    case 'done':
    case 'cached': return 'completed'
    case 'error':
    case 'blocked': return 'failed'
    default:
      if (runStatus === 'killed') return 'killed'
      if (runStatus === 'running') return 'running'
      return 'unknown'
  }
}

export function recordStatus(status: string | undefined): AgentOutcome | undefined {
  if (status === 'completed' || status === 'failed' || status === 'killed') return status
  return undefined
}

export function parseWorkflowLaunchText(text: string): { task_id?: string; run_id?: string } {
  const task = /Task ID:\s*(\S+)/.exec(text)
  const run = /Run ID:\s*(wf_\S+)/.exec(text)
  return { task_id: task?.[1], run_id: run?.[1] }
}

export function capText(text: string, maxChars: number): CappedText {
  return { text: text.length > maxChars ? text.slice(0, maxChars) : text, truncated: text.length > maxChars, total_chars: text.length }
}

export function capJson(value: unknown, maxChars: number): CappedText | undefined {
  if (value === undefined) return undefined
  const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2) ?? String(value)
  return capText(text, maxChars)
}
