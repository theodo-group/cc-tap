'use client'

import { useCallback, useMemo, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import type { AgentRun, AgentTimeline, WorkflowRun } from '@/types/claude'
import { AgentFlameChart, OUTCOME_COLORS, BUSY_COLOR, TICK_COLOR, CONTINUATION_COLOR, CONTEXT_EVENT_STYLE, describeContextEvent, ORCHESTRATOR_KEY, type MarkLayer } from './agent-flame-chart'
import { ToolFilterBar } from './tool-filter-bar'
import { filterColor, filterKey, filtersFromSearch, filtersToSearch, useToolSearches, type ToolFilter } from '@/lib/tool-filters'
import { isBlocked } from '@/lib/workflow-agents'
import type { ToolMatch } from '@/lib/tool-search'
import { Button } from '@/components/ui/button'
import { formatDayClock, formatClock } from '@/lib/time-scale'
import { inWindow, intersectsWindow, type TimeWindow } from '@/lib/time-window'
import { formatCost, formatDurationMs } from '@/lib/decode'
import { Bot, ZoomIn, ZoomOut, ExternalLink } from 'lucide-react'

interface Props {
  sessionId: string
  timeline: AgentTimeline
  window: TimeWindow | null
  expanded: Set<string> | undefined
  onExpandedChange(next: Set<string>): void
  onWindowChange(w: TimeWindow | null): void
  onSelectAgent(agent: AgentRun, atMs?: number): void
  onSelectWorkflow(run: WorkflowRun): void
  onOpenOrchestratorAt(timeMs: number): void
}

function Legend({ hasEvents, hasWorkflows }: { hasEvents: boolean; hasWorkflows: boolean }) {
  const items: Array<[string, string]> = [
    ['Orchestrator active', BUSY_COLOR],
    ['Completed', OUTCOME_COLORS.completed],
    ['Failed', OUTCOME_COLORS.failed],
    ['Killed', OUTCOME_COLORS.killed],
    ['Running', OUTCOME_COLORS.running],
    ['Unknown', OUTCOME_COLORS.unknown],
  ]
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {items.map(([label, color]) => (
        <span key={label} className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-4 rounded-sm" style={{ background: color }} /> {label}
        </span>
      ))}
      {hasWorkflows && (
        <span className="flex items-center gap-1.5">
          <span className="inline-flex h-2.5 w-4 overflow-hidden rounded-sm">
            <span className="h-full w-1/2" style={{ background: OUTCOME_COLORS.completed, opacity: 0.9 }} />
            <span className="h-full w-1/2" style={{ background: OUTCOME_COLORS.completed, opacity: 0.6 }} />
          </span>
          Workflow run (phases alternate)
        </span>
      )}
      {hasWorkflows && (
        <span className="flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-4 rounded-sm border border-dashed" style={{ borderColor: OUTCOME_COLORS.failed, background: `color-mix(in srgb, ${OUTCOME_COLORS.failed} 15%, transparent)` }} /> Blocked (never started)
        </span>
      )}
      <span className="flex items-center gap-1.5">
        <span className="inline-block h-3.5 w-[3px]" style={{ background: TICK_COLOR }} /> Human prompt (orchestrator){hasWorkflows ? ' · failed agent start (workflow run)' : ''}
      </span>
      <span className="text-muted-foreground/80">Click a bar to open the conversation at that time</span>
      <span className="flex items-center gap-1.5">
        <span className="inline-block h-3.5 w-[3px]" style={{ background: CONTINUATION_COLOR }} /> Continuation (message sent to an existing agent)
      </span>
      <span className="flex items-center gap-1.5">
        <span className="inline-block h-2.5 w-4 rounded-sm border border-dashed border-border bg-muted-foreground/10" /> Idle gap &gt; 30 min
      </span>
      {hasEvents && (Object.keys(CONTEXT_EVENT_STYLE) as Array<keyof typeof CONTEXT_EVENT_STYLE>).map(k => (
        <span key={k} className="flex items-center gap-1.5" style={{ color: CONTEXT_EVENT_STYLE[k].color }}>
          <span className="inline-block h-3.5 w-0 border-l border-dashed" style={{ borderColor: CONTEXT_EVENT_STYLE[k].color }} />
          {CONTEXT_EVENT_STYLE[k].glyph} {CONTEXT_EVENT_STYLE[k].label}
        </span>
      ))}
    </div>
  )
}

const MATCH_LIST_PAGE = 100

export function AgentTimelineTab({ sessionId, timeline, window: win, expanded: expandedState, onExpandedChange, onWindowChange, onSelectAgent, onSelectWorkflow, onOpenOrchestratorAt }: Props) {
  const runs = useMemo(() => timeline.workflows ?? [], [timeline])
  const expanded = useMemo(() => expandedState ?? new Set(runs.length === 1 ? [runs[0].id] : []), [expandedState, runs])
  const [zoom, setZoom] = useState(true)

  const searchParams = useSearchParams()
  const [filters, setFilters] = useState<ToolFilter[]>(() => filtersFromSearch(searchParams.toString()))
  const onFiltersChange = useCallback((next: ToolFilter[]) => {
    setFilters(next)
    const url = `${window.location.pathname}${filtersToSearch(window.location.search, next)}${window.location.hash}`
    window.history.replaceState(null, '', url)
  }, [])
  const searches = useToolSearches(sessionId, filters)
  const [listOpen, setListOpen] = useState(true)
  const [listLimit, setListLimit] = useState(MATCH_LIST_PAGE)

  const onToggle = useCallback((id: string) => {
    const next = new Set(expanded)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    onExpandedChange(next)
  }, [expanded, onExpandedChange])
  const onSelect = onSelectAgent
  const onOrchestratorClick = onOpenOrchestratorAt

  const parents = useMemo(() => new Map(timeline.agents.map(a => [a.id, a])), [timeline])
  const expandable = useMemo(
    () => [...timeline.agents.filter(a => a.children_count > 0).map(a => a.id), ...runs.filter(w => w.agent_count > 0).map(w => w.id)],
    [timeline, runs],
  )

  const visibleAgents = useMemo(() => timeline.agents.filter(a => intersectsWindow(a.start, a.end, win)), [timeline, win])
  const events = useMemo(() => timeline.context_events.filter(e => inWindow(e.timestamp, win)), [timeline, win])

  const layers = useMemo<MarkLayer[]>(() => filters.map((f, i) => {
    const key = filterKey(f)
    const st = searches.get(key)
    const byAgent = new Map<string, Array<[number, number]>>()
    if (st?.status === 'ok') {
      for (const m of st.result.matches) {
        if (!inWindow(m.timestamp, win)) continue
        const k = m.agent_id ?? ORCHESTRATOR_KEY
        const start = new Date(m.timestamp).getTime()
        const end = m.end_timestamp ? Math.max(start, new Date(m.end_timestamp).getTime()) : start
        byAgent.set(k, [...(byAgent.get(k) ?? []), [start, end]])
      }
    }
    return { key, color: filterColor(i), byAgent }
  }), [filters, searches, win])

  const countsInWindow = useMemo(() => new Map(layers.map(l => [l.key, [...l.byAgent.values()].reduce((s, xs) => s + xs.length, 0)])), [layers])

  const matchList = useMemo(() => {
    const out: Array<ToolMatch & { color: string }> = []
    filters.forEach((f, i) => {
      const st = searches.get(filterKey(f))
      if (st?.status !== 'ok') return
      for (const m of st.result.matches) if (inWindow(m.timestamp, win)) out.push({ ...m, color: filterColor(i) })
    })
    return out.sort((a, b) => a.timestamp.localeCompare(b.timestamp))
  }, [filters, searches, win])

  const stats = useMemo(() => {
    const plain = visibleAgents.filter(a => !a.workflow)
    const top = plain.filter(a => !a.parent_id)
    const wfAgents = visibleAgents.filter(a => a.workflow)
    const visibleRuns = runs.filter(w => intersectsWindow(w.start, w.end, win))
    const cost = visibleAgents.reduce((s, a) => s + a.estimated_cost, 0)
    const blocked = wfAgents.filter(isBlocked).length
    const failed = visibleAgents.filter(a => a.outcome === 'failed' && !isBlocked(a)).length
    const killed = visibleAgents.filter(a => a.outcome === 'killed' && !isBlocked(a)).length
    const running = visibleAgents.filter(a => a.outcome === 'running').length + visibleRuns.filter(w => w.status === 'running').length
    return { top: top.length, nested: plain.length - top.length, runs: visibleRuns.length, wfAgents: wfAgents.length, cost, failed, killed, blocked, running }
  }, [visibleAgents, runs, win])
  const empty = timeline.agents.length === 0 && runs.length === 0

  const start = win?.from ?? new Date(timeline.start).getTime()
  const end = win?.to ?? new Date(timeline.end).getTime()
  const sameDay = new Date(start).toDateString() === new Date(end).toDateString()

  return (
    <div className="flex flex-col gap-4 px-4 py-5 md:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-sm">
          {empty && (
            <span className="inline-flex items-center gap-1.5 text-muted-foreground"><Bot className="h-4 w-4" /> No sub-agents or workflow runs in this session</span>
          )}
          {!empty && (
            <span className="font-medium">
              {[stats.top > 0 && `${stats.top} sub-agent${stats.top === 1 ? '' : 's'}`, stats.runs > 0 && `${stats.runs} workflow run${stats.runs === 1 ? '' : 's'}`].filter(Boolean).join(' · ') || '0 sub-agents'}
            </span>
          )}
          {stats.nested > 0 && <span className="text-muted-foreground"> · {stats.nested} nested</span>}
          {stats.wfAgents > 0 && <span className="text-muted-foreground"> · {stats.wfAgents} workflow agents</span>}
          {stats.failed > 0 && <span style={{ color: OUTCOME_COLORS.failed }}> · {stats.failed} failed</span>}
          {stats.killed > 0 && <span style={{ color: OUTCOME_COLORS.killed }}> · {stats.killed} killed</span>}
          {stats.blocked > 0 && <span style={{ color: OUTCOME_COLORS.failed }}> · {stats.blocked} blocked</span>}
          {stats.running > 0 && <span style={{ color: OUTCOME_COLORS.running }}> · {stats.running} running</span>}
          <span className="text-muted-foreground"> · agents cost {formatCost(stats.cost)}</span>
          {win && <span className="text-muted-foreground"> · in the selected window</span>}
          <span className="ml-3 font-mono text-xs uppercase tracking-widest text-muted-foreground">
            {formatDayClock(start)} → {sameDay ? formatClock(end) : formatDayClock(end)}
          </span>
        </div>
        <div className="flex gap-2">
          {win && (
            <Button variant={zoom ? 'secondary' : 'ghost'} size="sm" className="gap-1.5" onClick={() => setZoom(z => !z)}>
              {zoom ? <ZoomOut className="h-3.5 w-3.5" /> : <ZoomIn className="h-3.5 w-3.5" />}
              {zoom ? 'Show whole session' : 'Zoom to window'}
            </Button>
          )}
          {expandable.length > 0 && (
            <>
              <Button variant="ghost" size="sm" onClick={() => onExpandedChange(new Set(expandable))}>Expand all</Button>
              <Button variant="ghost" size="sm" onClick={() => onExpandedChange(new Set())}>Collapse all</Button>
            </>
          )}
        </div>
      </div>

      <Legend hasEvents={timeline.context_events.length > 0} hasWorkflows={runs.length > 0} />

      <ToolFilterBar filters={filters} states={searches} countsInWindow={countsInWindow} hasWindow={!!win} onChange={onFiltersChange} />

      <div className="overflow-x-auto rounded-xl border border-border bg-card p-2">
        <AgentFlameChart
          timeline={timeline}
          expanded={expanded}
          window={win}
          zoom={zoom}
          layers={layers}
          onToggle={onToggle}
          onSelect={onSelect}
          onOrchestratorClick={onOrchestratorClick}
          onSelectWorkflow={onSelectWorkflow}
          onWindowChange={onWindowChange}
        />
      </div>

      {filters.length > 0 && (
        <div className="rounded-xl border border-border bg-card px-4 py-3">
          <button
            type="button"
            className="flex w-full items-center justify-between text-left text-xs font-semibold uppercase tracking-widest text-muted-foreground transition-colors hover:text-foreground"
            onClick={() => setListOpen(o => !o)}
          >
            <span>Matches · {matchList.length}{win ? ' in the selected window' : ''}</span>
            <span>{listOpen ? '▾' : '▸'}</span>
          </button>
          {listOpen && (
            <ul className="mt-2 divide-y divide-border/60 text-sm">
              {matchList.length === 0 && <li className="py-2 text-muted-foreground">No matching tool call.</li>}
              {matchList.slice(0, listLimit).map(m => {
                const agent = m.agent_id ? parents.get(m.agent_id) : undefined
                const open = () => {
                  const at = new Date(m.timestamp).getTime()
                  if (!m.agent_id) onOpenOrchestratorAt(at)
                  else if (agent) onSelectAgent(agent, at)
                }
                return (
                  <li key={`${m.tool_use_id}-${m.color}`} className="flex items-baseline gap-3 py-1.5">
                    <span className="mt-1 inline-block h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: m.color }} />
                    <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                      {formatDayClock(new Date(m.timestamp).getTime())}
                      {m.end_timestamp && <span className="text-muted-foreground/60"> · {formatDurationMs(Math.max(0, new Date(m.end_timestamp).getTime() - new Date(m.timestamp).getTime()))}</span>}
                    </span>
                    <button type="button" onClick={open} className="shrink-0 max-w-48 truncate text-left text-xs hover:underline" title={agent?.description ?? 'Orchestrator'}>
                      {agent?.description ?? m.agent_description ?? 'Orchestrator'}
                    </button>
                    <span className="shrink-0 rounded-sm border border-border px-1 font-mono text-[10px] text-muted-foreground">{m.tool}{m.in_result ? ' · result' : ''}{m.is_error ? ' · error' : ''}</span>
                    <span className="min-w-0 flex-1 truncate font-mono text-xs" title={m.snippet}>{m.snippet}</span>
                    <button type="button" onClick={open} className="shrink-0 text-muted-foreground hover:text-foreground" aria-label="Open">
                      <ExternalLink className="h-3.5 w-3.5" />
                    </button>
                  </li>
                )
              })}
              {matchList.length > listLimit && (
                <li className="py-2">
                  <Button variant="ghost" size="sm" onClick={() => setListLimit(n => n + MATCH_LIST_PAGE)}>
                    Show {Math.min(MATCH_LIST_PAGE, matchList.length - listLimit)} more of {matchList.length - listLimit}
                  </Button>
                </li>
              )}
            </ul>
          )}
        </div>
      )}

      {events.length > 0 && (
        <div className="rounded-xl border border-border bg-card px-4 py-3">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Context management{win ? ' · in the selected window' : ''}
          </h3>
          <ul className="space-y-1 text-sm">
            {events.map(e => {
              const st = CONTEXT_EVENT_STYLE[e.type]
              return (
                <li key={e.uuid || e.timestamp} className="flex flex-wrap items-baseline gap-x-3">
                  <span className="font-mono text-xs text-muted-foreground tabular-nums">{formatDayClock(new Date(e.timestamp).getTime())}</span>
                  <span className="font-medium" style={{ color: st.color }}>{st.glyph} {st.label}</span>
                  <span className="text-muted-foreground">{describeContextEvent(e)}</span>
                </li>
              )
            })}
          </ul>
        </div>
      )}

    </div>
  )
}
