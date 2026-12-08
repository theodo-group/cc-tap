import type { AgentRun, WorkflowAgentState, WorkflowRun } from '@/types/claude'

export const WORKFLOW_STATE_LABEL: Record<WorkflowAgentState, string> = {
  done:    'done',
  cached:  'cached',
  error:   'failed',
  blocked: 'blocked',
  running: 'running',
  queued:  'queued',
}

export function attemptLabel(attempt: number | undefined, reason: string | undefined): string | null {
  if (!attempt || attempt < 2) return null
  return reason ? `attempt ${attempt} (${reason})` : `attempt ${attempt}`
}

export function isBlocked(a: AgentRun): boolean {
  return a.workflow?.state === 'blocked'
}

export function isWorkflowFailure(a: AgentRun): boolean {
  return a.workflow?.state === 'error' || a.workflow?.state === 'blocked'
}

export function groupByRun(agents: AgentRun[]): Map<string, AgentRun[]> {
  const out = new Map<string, AgentRun[]>()
  for (const a of agents) {
    if (!a.workflow) continue
    out.set(a.workflow.id, [...(out.get(a.workflow.id) ?? []), a])
  }
  return out
}

export function sortWorkflowAgents(agents: AgentRun[]): AgentRun[] {
  const rank = (a: AgentRun) => a.workflow?.phase_number ?? Number.MAX_SAFE_INTEGER
  return [...agents].sort((a, b) => rank(a) - rank(b) || a.start.localeCompare(b.start) || (a.workflow?.index ?? 0) - (b.workflow?.index ?? 0))
}

export function phaseSpans(run: WorkflowRun, agents: AgentRun[]): Array<{ number: number; title: string; start: number; end: number }> {
  const out: Array<{ number: number; title: string; start: number; end: number }> = []
  for (const p of [...run.phases].sort((a, b) => a.number - b.number)) {
    const own = agents.filter(a => a.workflow?.phase_number === p.number)
    if (own.length === 0) continue
    const start = Math.min(...own.map(a => new Date(a.start).getTime()))
    const end = Math.max(...own.map(a => new Date(a.end).getTime()))
    if (Number.isFinite(start) && Number.isFinite(end)) out.push({ number: p.number, title: p.title, start, end: Math.max(start, end) })
  }
  return out
}

export function workflowAgentLabel(run: WorkflowRun | undefined, a: AgentRun): string {
  if (run && run.phases.length > 1 && a.workflow?.phase_number !== undefined) return `P${a.workflow.phase_number} · ${a.description}`
  return a.description
}
