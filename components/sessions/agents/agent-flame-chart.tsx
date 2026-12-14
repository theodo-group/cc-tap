'use client'

import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ComposedChart,
  Bar,
  XAxis,
  YAxis,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  type BarShapeProps,
  type YAxisTickContentProps,
} from 'recharts'
import type { AgentRun, AgentOutcome, AgentTimeline, ContextEvent, ContextEventType, WorkflowAgentState, WorkflowRun } from '@/types/claude'
import { buildCompressedScale, clockTicks, formatClock, formatDayClock, type CompressedScale } from '@/lib/time-scale'
import { intersectsWindow, normalizeWindow, timelineIntervals, type TimeWindow } from '@/lib/time-window'
import { formatCost, formatDurationMs, formatTokens, pluralize } from '@/lib/decode'
import { WORKFLOW_STATE_LABEL, attemptLabel, groupByRun, isWorkflowFailure, phaseSpans, sortWorkflowAgents, workflowAgentLabel } from '@/lib/workflow-agents'

export const OUTCOME_COLORS: Record<AgentOutcome, string> = {
  completed: 'var(--tap-good)',
  failed:    'var(--viz-outcome-failed)',
  killed:    'var(--viz-outcome-killed)',
  running:   'var(--tap-series-2)',
  unknown:   'var(--muted-foreground)',
}
export const WORKFLOW_STATE_COLORS: Record<WorkflowAgentState, string> = {
  done:    OUTCOME_COLORS.completed,
  cached:  OUTCOME_COLORS.completed,
  error:   OUTCOME_COLORS.failed,
  blocked: OUTCOME_COLORS.failed,
  running: OUTCOME_COLORS.running,
  queued:  OUTCOME_COLORS.unknown,
}
export const BUSY_COLOR = 'var(--tap-series-2)'
export const TICK_COLOR = 'var(--tap-series-1)'
export const CONTINUATION_COLOR = 'var(--tap-series-4)'
export const BASE_COLOR = 'var(--muted)'
export const WINDOW_COLOR = 'var(--primary)'
export const ORCHESTRATOR_KEY = '__orchestrator'

export const CONTEXT_EVENT_STYLE: Record<ContextEventType, { color: string; glyph: string; label: string }> = {
  compact: { color: 'var(--tap-warn)', glyph: '⚡', label: 'Compaction' },
  clear:   { color: 'var(--tap-bad)', glyph: '⌫', label: 'Clear' },
  rewind:  { color: 'var(--tap-series-4)', glyph: '↶', label: 'Rewind' },
}

const ROW_HEIGHT = 32
const MIN_WIDTH = 720
export const GAP_THRESHOLD_MS = 30 * 60_000
const LABEL_WIDTH = 300
const LABEL_PAD = 8
const INDENT = 16
const DURATION_WIDTH = 72
const COUNT_WIDTH = 40
const MARGIN = { top: 4, right: 8, bottom: 4, left: 8 }
const X_AXIS_HEIGHT = 32
const chartHeight = (rowCount: number) => rowCount * ROW_HEIGHT + X_AXIS_HEIGHT + MARGIN.top + MARGIN.bottom
const PLOT_LEFT = MARGIN.left + LABEL_WIDTH
const plotRight = (layerCount: number) => MARGIN.right + DURATION_WIDTH + Math.min(layerCount, 4) * COUNT_WIDTH
const DRAG_MIN_PX = 5

export interface MarkLayer {
  key: string
  color: string
  byAgent: Map<string, Array<[number, number]>>
}

export interface RowMarks {
  color: string
  xs: Array<[number, number]>
  own: number
  rolled: number
}

export interface ChartRow {
  key: string
  label: string
  depth: number
  kind: 'orchestrator' | 'agent' | 'workflow'
  agent?: AgentRun
  workflow?: WorkflowRun
  expandable: boolean
  expanded: boolean
  range: [number, number]
  segments: Array<[number, number]>
  ticks: number[]
  color: string
  durationLabel: string
  startMs: number
  endMs: number
  dim: boolean
  marks: RowMarks[]
}

interface Props {
  timeline: AgentTimeline
  expanded: Set<string>
  window: TimeWindow | null
  zoom: boolean
  layers: MarkLayer[]
  onToggle(agentId: string): void
  onSelect(agent: AgentRun, atMs?: number): void
  onOrchestratorClick?(atMs: number): void
  onSelectWorkflow?(run: WorkflowRun): void
  onWindowChange(w: TimeWindow | null): void
}

const ms = (iso: string) => new Date(iso).getTime()

export function buildRows(
  timeline: AgentTimeline,
  expanded: Set<string>,
  scale: CompressedScale,
  win: TimeWindow | null,
  zoom = false,
  layers: MarkLayer[] = [],
): ChartRow[] {
  const rows: ChartRow[] = []
  const clip = zoom && win ? win : null
  const lo = clip ? clip.from : -Infinity
  const hi = clip ? clip.to : Infinity
  const clamp = (t: number) => Math.min(hi, Math.max(lo, t))
  const inside = (t: number) => t >= lo && t <= hi
  const clipSeg = ([a, b]: [number, number]): [number, number] | null =>
    b < lo || a > hi ? null : [clamp(a), clamp(b)]

  const start = clamp(ms(timeline.start))
  const end = clamp(ms(timeline.end))

  const children = new Map<string, AgentRun[]>()
  for (const a of timeline.agents) {
    if (a.parent_id) children.set(a.parent_id, [...(children.get(a.parent_id) ?? []), a])
  }
  const descendants = (id: string): string[] => (children.get(id) ?? []).flatMap(k => [k.id, ...descendants(k.id)])
  const runs = timeline.workflows ?? []
  const runById = new Map(runs.map(w => [w.id, w]))
  const runAgents = groupByRun(timeline.agents)

  const marksFor = (agentKey: string, rolledIds: string[]): RowMarks[] =>
    layers.map(layer => {
      const own = (layer.byAgent.get(agentKey) ?? []).filter(([a]) => inside(a))
      const rolled = rolledIds.flatMap(id => layer.byAgent.get(id) ?? []).filter(([a]) => inside(a))
      return {
        color: layer.color,
        xs: [...own, ...rolled].map(([a, b]) => [scale.toX(clamp(a)), scale.toX(clamp(b))] as [number, number]),
        own: own.length,
        rolled: rolled.length,
      }
    })

  rows.push({
    key: ORCHESTRATOR_KEY,
    label: 'Orchestrator',
    depth: 0,
    kind: 'orchestrator',
    expandable: false,
    expanded: false,
    range: [scale.toX(start), scale.toX(end)],
    segments: timeline.orchestrator.busy
      .map(s => clipSeg([ms(s.start), ms(s.end)]))
      .filter((x): x is [number, number] => !!x)
      .map(([a, b]) => [scale.toX(a), scale.toX(b)]),
    ticks: timeline.orchestrator.prompts.map(p => ms(p.timestamp)).filter(inside).map(t => scale.toX(t)),
    color: BUSY_COLOR,
    durationLabel: formatDurationMs(end - start),
    startMs: start,
    endMs: end,
    dim: false,
    marks: marksFor(ORCHESTRATOR_KEY, []),
  })

  const push = (a: AgentRun, depth: number) => {
    const s0 = ms(a.start), e0 = ms(a.end)
    if (clip && !intersectsWindow(s0, e0, clip)) return
    const s = clamp(s0), e = clamp(e0)
    const kids = children.get(a.id) ?? []
    rows.push({
      key: a.id,
      label: workflowAgentLabel(a.workflow ? runById.get(a.workflow.id) : undefined, a),
      depth,
      kind: 'agent',
      agent: a,
      expandable: kids.length > 0,
      expanded: expanded.has(a.id),
      range: [scale.toX(s), scale.toX(e)],
      segments: [],
      ticks: a.continued_at.map(n => ms(n)).filter(inside).map(t => scale.toX(t)),
      color: OUTCOME_COLORS[a.outcome],
      durationLabel: formatDurationMs(a.duration_ms),
      startMs: s0,
      endMs: e0,
      dim: !clip && !intersectsWindow(s0, e0, win),
      marks: marksFor(a.id, expanded.has(a.id) ? [] : descendants(a.id)),
    })
    if (expanded.has(a.id)) for (const k of kids) push(k, depth + 1)
  }

  const pushRun = (w: WorkflowRun) => {
    const s0 = ms(w.start), e0 = ms(w.end)
    if (clip && !intersectsWindow(s0, e0, clip)) return
    const s = clamp(s0), e = clamp(e0)
    const kids = sortWorkflowAgents(runAgents.get(w.id) ?? [])
    const open = expanded.has(w.id)
    rows.push({
      key: w.id,
      label: w.name,
      depth: 1,
      kind: 'workflow',
      workflow: w,
      expandable: kids.length > 0,
      expanded: open,
      range: [scale.toX(s), scale.toX(e)],
      segments: phaseSpans(w, kids)
        .map(p => clipSeg([p.start, p.end]))
        .filter((x): x is [number, number] => !!x)
        .map(([a, b]) => [scale.toX(a), scale.toX(b)]),
      ticks: kids.filter(isWorkflowFailure).map(a => ms(a.start)).filter(inside).map(t => scale.toX(t)),
      color: OUTCOME_COLORS[w.status],
      durationLabel: formatDurationMs(w.duration_ms),
      startMs: s0,
      endMs: e0,
      dim: !clip && !intersectsWindow(s0, e0, win),
      marks: marksFor(w.id, open ? [] : kids.map(k => k.id)),
    })
    if (open) for (const k of kids) push(k, 2)
  }

  const top: Array<{ start: string; agent?: AgentRun; run?: WorkflowRun }> = [
    ...timeline.agents.filter(a => !a.parent_id && !(a.workflow && runById.has(a.workflow.id))).map(a => ({ start: a.start, agent: a })),
    ...runs.map(w => ({ start: w.start, run: w })),
  ].sort((a, b) => a.start.localeCompare(b.start))
  for (const t of top) {
    if (t.run) pushRun(t.run)
    else if (t.agent) push(t.agent, 1)
  }
  return rows
}

interface ShapeCallbacks {
  onHover(row: ChartRow | null): void
  onRowClick(row: ChartRow, px: number, rect: DOMRect): void
  orchestratorClickable: boolean
}

function makeRowShape(cb: ShapeCallbacks) {
  return function RowShape(props: BarShapeProps) {
    const { x, y, width, height, payload, background } = props as {
      x: number; y: number; width: number; height: number; payload: ChartRow
      background?: { x: number; y: number; width: number; height: number }
    }
    if (!payload || !Number.isFinite(x)) return null
    const [x0, x1] = payload.range
    const span = Math.max(x1 - x0, 1)
    const px = width / span
    const barH = Math.max(6, height - 12)
    const barY = y + (height - barH) / 2
    const w = Math.max(width, 3)
    const toPx = (v: number) => x + (v - x0) * px
    const opacity = payload.dim ? 0.25 : 1
    const tickColor = payload.kind === 'agent' ? CONTINUATION_COLOR : TICK_COLOR
    const running = payload.kind === 'workflow' ? payload.workflow?.status === 'running' : payload.agent?.outcome === 'running'
    const isGroup = payload.kind !== 'agent'
    const blocked = payload.agent?.workflow?.state === 'blocked'

    const band = background ?? { x, y, width, height }
    const enter = () => cb.onHover(payload)

    const clickable = payload.kind !== 'orchestrator' || cb.orchestratorClickable
    return (
      <g opacity={opacity} style={{ cursor: clickable ? 'pointer' : 'default' }}>
        <rect
          x={band.x} y={band.y} width={band.width} height={band.height}
          className={clickable ? 'fill-transparent hover:fill-muted/50' : 'fill-transparent'}
          onMouseEnter={enter} onMouseLeave={() => cb.onHover(null)}
          onClick={e => {
            const rect = (e.currentTarget as Element).closest('[data-flame-chart]')?.getBoundingClientRect()
            if (rect) cb.onRowClick(payload, e.clientX - rect.left, rect)
          }}
        />
        {isGroup && (
          <rect
            x={x} y={barY} width={w} height={barH} rx={2} pointerEvents="none"
            fill={payload.kind === 'workflow' ? payload.color : BASE_COLOR}
            opacity={payload.kind === 'workflow' ? (payload.segments.length > 0 ? 0.35 : 0.8) : 1}
            className={running && payload.kind === 'workflow' && payload.segments.length === 0 ? 'animate-pulse' : undefined}
          />
        )}
        {isGroup
          ? payload.segments.map(([s, e], i) => (
              <rect
                key={i} x={toPx(s)} y={barY} width={Math.max((e - s) * px, 2)} height={barH} pointerEvents="none"
                fill={payload.kind === 'workflow' ? payload.color : BUSY_COLOR}
                opacity={payload.kind === 'workflow' && i % 2 ? 0.6 : 0.9}
                className={running && payload.kind === 'workflow' ? 'animate-pulse' : undefined}
              />
            ))
          : blocked
            ? <rect x={x + 0.5} y={barY + 0.5} width={Math.max(w - 1, 2)} height={barH - 1} rx={2} fill={payload.color} fillOpacity={0.15} stroke={payload.color} strokeDasharray="3 2" pointerEvents="none" />
            : <rect x={x} y={barY} width={w} height={barH} rx={2} fill={payload.color} className={running ? 'animate-pulse' : undefined} pointerEvents="none" />}
        {payload.ticks.map((t, i) => (
          <rect key={`t${i}`} x={toPx(t) - 1.5} y={barY - 3} width={3} height={barH + 6} fill={tickColor} pointerEvents="none" />
        ))}
        {payload.marks.map((m, li) =>
          m.xs.map(([a, b], i) => {
            const wpx = Math.max(1, (b - a) * px)
            return <rect key={`m${li}-${i}`} x={toPx(a) - (wpx <= 1 ? 0.5 : 0)} y={y + 1} width={wpx} height={height - 2} fill={m.color} opacity={0.55} pointerEvents="none" />
          }),
        )}
      </g>
    )
  }
}

function makeRightTick(rowsByKey: Map<string, ChartRow>) {
  return function RightTick(props: YAxisTickContentProps) {
    const { x, y, payload } = props as { x: number; y: number; payload: { value: string } }
    const row = rowsByKey.get(payload.value)
    if (!row) return null
    return (
      <g opacity={row.dim ? 0.4 : 1}>
        <text x={x + 6} y={y} dy={4} fontSize={11} fill="var(--muted-foreground)" fontFamily="ui-monospace, monospace">
          {row.durationLabel}
        </text>
        {row.marks.slice(0, 4).map((m, i) => {
          const total = m.own + m.rolled
          return (
            <text key={i} x={x + DURATION_WIDTH + i * COUNT_WIDTH} y={y} dy={4} fontSize={11} fontFamily="ui-monospace, monospace" fill={total ? m.color : 'var(--muted-foreground)'} opacity={total ? 1 : 0.35}>
              {m.rolled ? `${m.own}+${m.rolled}` : String(total)}
            </text>
          )
        })}
      </g>
    )
  }
}

function makeRowTick(rowsByKey: Map<string, ChartRow>, onToggle: (id: string) => void, onSelect: (a: AgentRun) => void, onSelectWorkflow?: (w: WorkflowRun) => void) {
  return function RowTick(props: YAxisTickContentProps) {
    const { x, y, payload } = props as { x: number; y: number; payload: { value: string } }
    const row = rowsByKey.get(payload.value)
    if (!row) return null
    const isOrch = row.kind === 'orchestrator'
    const isRun = row.kind === 'workflow'
    const nested = row.depth > 1
    const outcome = row.agent?.outcome ?? row.workflow?.status
    const stopped = outcome === 'failed' || outcome === 'killed'
    const level = Math.max(0, row.depth - 1)
    const left = x - LABEL_WIDTH + LABEL_PAD
    const slot = left + level * INDENT
    const textX = slot + INDENT
    const count = row.workflow?.agent_count ?? row.agent?.children_count ?? 0
    const failures = row.workflow ? row.workflow.error_count : 0
    const label = row.expandable
      ? `${row.label} · ${count}${!row.expanded && failures > 0 ? ` · ${failures} failed` : ''}`
      : row.label
    const maxChars = Math.max(10, Math.floor((x - 6 - textX) / 7.2))
    const shown = label.length > maxChars ? label.slice(0, maxChars - 1) + '…' : label
    const open = () => {
      if (row.agent) onSelect(row.agent)
      else if (row.workflow) onSelectWorkflow?.(row.workflow)
    }
    const toggle = (e: React.SyntheticEvent) => { e.stopPropagation(); onToggle(row.key) }
    const onToggleKey = (e: React.KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return
      e.preventDefault()
      toggle(e)
    }
    const toggleLabel = `${row.expanded ? 'Collapse' : 'Expand'} ${isRun ? 'workflow agents' : 'sub-agents'} of ${row.label}`
    const cx = slot + INDENT / 2
    const opens = row.kind === 'agent' || Boolean(isRun && onSelectWorkflow)
    return (
      <g onClick={open} className={opens ? 'group/label' : undefined} style={{ cursor: opens ? 'pointer' : 'default' }} opacity={row.dim ? 0.4 : 1}>
        <title>{stopped ? `${label} · ${outcome}` : label}</title>
        {Array.from({ length: level }, (_, k) => (
          <line
            key={k} x1={left + k * INDENT + INDENT / 2} x2={left + k * INDENT + INDENT / 2} y1={y - ROW_HEIGHT / 2} y2={y + ROW_HEIGHT / 2}
            stroke="var(--muted-foreground)" strokeOpacity={0.35} pointerEvents="none"
          />
        ))}
        {row.expandable && (
          <g
            role="button" tabIndex={0} aria-label={toggleLabel} aria-expanded={row.expanded} data-toggle={row.key}
            className="group" onClick={toggle} onKeyDown={onToggleKey} style={{ cursor: 'pointer' }}
          >
            <title>{toggleLabel}</title>
            <rect x={slot} y={y - INDENT / 2 - 2} width={INDENT} height={INDENT + 4} rx={3} strokeWidth={1.5} className="fill-transparent group-hover:fill-accent group-focus-visible:stroke-ring" />
            <path
              d={row.expanded ? 'M -3.5 -1.5 L 0 2 L 3.5 -1.5' : 'M -1.5 -3.5 L 2 0 L -1.5 3.5'} transform={`translate(${cx} ${y})`}
              fill="none" stroke="var(--foreground)" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none"
            />
          </g>
        )}
        <text
          x={textX}
          y={y}
          dy={4}
          className="group-hover/label:underline group-has-[[data-toggle]:hover]/label:no-underline"
          fontSize={isOrch ? 13 : 12}
          fontWeight={isOrch || isRun || (stopped && !nested) ? 600 : 400}
          fill={stopped ? OUTCOME_COLORS[outcome] : nested ? 'var(--muted-foreground)' : 'var(--foreground)'}
        >
          {shown}
        </text>
      </g>
    )
  }
}

function formatClockSeconds(time: number): string {
  const d = new Date(time)
  return `${formatDayClock(time)}:${String(d.getSeconds()).padStart(2, '0')}`
}

const snippet = (text: string | undefined, len = 120) => (text ? (text.length > len ? text.slice(0, len - 1) + '…' : text) : undefined)

function HoverCard({ row, left, top, cursorTime }: { row: ChartRow; left: number; top: number; cursorTime: number | null }) {
  const a = row.agent
  const w = row.workflow
  return (
    <div
      className="pointer-events-none fixed z-50 w-[270px] rounded-md border border-border bg-popover px-3 py-2 text-xs shadow-md"
      style={{ left, top }}
    >
      {cursorTime != null && (
        <div className="mb-1 font-mono text-[11px] tabular-nums text-primary">{formatClockSeconds(cursorTime)}</div>
      )}
      <div className="font-medium">{row.label}</div>
      <div className="text-muted-foreground tabular-nums">
        {formatDayClock(row.startMs)} → {formatClock(row.endMs)} · {row.durationLabel}
      </div>
      {a && (
        <div className="mt-1 flex flex-wrap gap-x-3 text-muted-foreground">
          <span style={{ color: row.color }}>{a.outcome}</span>
          <span>{a.agent_type}{a.model ? ` · ${a.model}` : ''}</span>
          <span>{a.turns} turns</span>
          {a.continued_at.length > 0 && <span style={{ color: CONTINUATION_COLOR }}>{a.continued_at.length} continuation{a.continued_at.length > 1 ? 's' : ''}</span>}
          {a.children_count > 0 && <span>{a.children_count} sub-agents</span>}
          {a.workflow?.phase && <span>P{a.workflow?.phase_number ?? '?'} {a.workflow?.phase}</span>}
          {a.workflow?.state && <span style={{ color: WORKFLOW_STATE_COLORS[a.workflow?.state] }}>{WORKFLOW_STATE_LABEL[a.workflow?.state]}</span>}
          {attemptLabel(a.workflow?.attempt, a.workflow?.attempt_reason) && <span>{attemptLabel(a.workflow?.attempt, a.workflow?.attempt_reason)}</span>}
          {a.workflow?.tool_calls != null && <span>{a.workflow?.tool_calls} tool calls</span>}
          {a.has_transcript === false && <span className="italic">No transcript (never started)</span>}
        </div>
      )}
      {a?.workflow?.error && <div className="mt-1" style={{ color: OUTCOME_COLORS.failed }}>{snippet(a.workflow?.error)}</div>}
      {w && (
        <div className="mt-1 flex flex-wrap gap-x-3 text-muted-foreground">
          <span style={{ color: row.color }}>{w.status}</span>
          {w.attempts > 1 && <span>{w.attempts} attempts</span>}
          {!w.has_record && <span className="italic">record pending</span>}
          <span>{w.agent_count} {pluralize(w.agent_count, 'agent')}</span>
          {w.done_count > 0 && <span style={{ color: OUTCOME_COLORS.completed }}>{w.done_count} done</span>}
          {w.error_count - w.blocked_count > 0 && <span style={{ color: OUTCOME_COLORS.failed }}>{w.error_count - w.blocked_count} failed</span>}
          {w.blocked_count > 0 && <span style={{ color: OUTCOME_COLORS.failed }}>{w.blocked_count} blocked</span>}
          {w.running_count > 0 && <span style={{ color: OUTCOME_COLORS.running }}>{w.running_count} running</span>}
          {w.queued_count > 0 && <span style={{ color: WORKFLOW_STATE_COLORS.queued }}>{w.queued_count} queued</span>}
          {w.total_tool_calls != null && <span>{w.total_tool_calls} tool calls</span>}
          {w.total_tokens != null && <span>{formatTokens(w.total_tokens)} tokens</span>}
          <span>{formatCost(w.estimated_cost)}</span>
        </div>
      )}
      {w && w.phases.length > 0 && (
        <div className="mt-1 text-muted-foreground">{snippet(w.phases.map(p => `P${p.number} ${p.title}`).join(' · '), 160)}</div>
      )}
      {w?.error && <div className="mt-1" style={{ color: OUTCOME_COLORS.failed }}>{snippet(w.error)}</div>}
      {!a && !w && (
        <div className="mt-1 text-muted-foreground">
          {row.segments.length} active turns · {row.ticks.length} human prompts
        </div>
      )}
      {row.marks.some(m => m.own + m.rolled > 0) && (
        <div className="mt-1 flex flex-wrap gap-x-3">
          {row.marks.map((m, i) => (m.own + m.rolled > 0) && (
            <span key={i} style={{ color: m.color }}>{m.own + m.rolled} match{m.own + m.rolled > 1 ? 'es' : ''}{m.rolled ? ` (${m.rolled} in sub-agents)` : ''}</span>
          ))}
        </div>
      )}
      {row.dim && <div className="mt-1 italic text-muted-foreground">Outside the selected window</div>}
    </div>
  )
}

export function describeContextEvent(e: ContextEvent): string {
  if (e.type === 'compact') {
    const parts: string[] = [e.trigger]
    if (e.pre_tokens != null && e.post_tokens != null) parts.push(`${formatTokens(e.pre_tokens)} → ${formatTokens(e.post_tokens)} tokens`)
    if (e.duration_ms != null) parts.push(formatDurationMs(e.duration_ms))
    return parts.filter(Boolean).join(' · ')
  }
  if (e.type === 'rewind') return `${e.discarded_turns} turn${e.discarded_turns === 1 ? '' : 's'} discarded`
  return 'conversation cleared'
}

export function AgentFlameChart({ timeline, expanded, window: win, zoom, layers, onToggle, onSelect, onOrchestratorClick, onSelectWorkflow, onWindowChange }: Props) {
  const wrapperRef = useRef<HTMLDivElement>(null)
  const [hoverRow, setHoverRow] = useState<ChartRow | null>(null)
  const [pointer, setPointer] = useState<{ left: number; top: number } | null>(null)
  const [cursor, setCursor] = useState<{ px: number; time: number } | null>(null)
  const [drag, setDrag] = useState<{ start: number; current: number } | null>(null)
  const suppressClick = useRef(false)

  const zoomed = zoom && !!win
  const scale = useMemo(() => {
    if (zoomed && win) return buildCompressedScale([{ start: win.from, end: win.to }], GAP_THRESHOLD_MS, 0)
    const intervals = timelineIntervals(timeline)
    const probe = buildCompressedScale(intervals, GAP_THRESHOLD_MS, 0)
    const active = probe.compressedWidth
    const n = Math.max(1, probe.breaks.length)
    const gapWidth = Math.max(30_000, Math.min(active * 0.04, (active * 0.15) / n))
    return buildCompressedScale(intervals, GAP_THRESHOLD_MS, gapWidth)
  }, [timeline, zoomed, win])

  const rows = useMemo(() => buildRows(timeline, expanded, scale, win, zoomed, layers), [timeline, expanded, scale, win, zoomed, layers])
  const rightWidth = DURATION_WIDTH + Math.min(layers.length, 4) * COUNT_WIDTH
  const PLOT_RIGHT = plotRight(layers.length)
  const events = useMemo(
    () => (zoomed && win ? timeline.context_events.filter(e => { const t = ms(e.timestamp); return t >= win.from && t <= win.to }) : timeline.context_events),
    [timeline, zoomed, win],
  )
  const rowsByKey = useMemo(() => new Map(rows.map(r => [r.key, r])), [rows])
  const ticks = useMemo(() => clockTicks(scale, 8), [scale])
  const tickLabel = useMemo(() => {
    const seen = new Set<number>()
    return new Map(ticks.map(t => {
      const block = scale.blocks.findIndex(b => t.time >= b.start && t.time <= b.end)
      const first = !seen.has(block)
      seen.add(block)
      return [t.x, first && scale.blocks.length > 1 ? formatDayClock(t.time) : formatClock(t.time)]
    }))
  }, [ticks, scale])

  const RowTick = useMemo(() => makeRowTick(rowsByKey, onToggle, onSelect, onSelectWorkflow), [rowsByKey, onToggle, onSelect, onSelectWorkflow])
  const RightTick = useMemo(() => makeRightTick(rowsByKey), [rowsByKey])

  const pxToTime = useCallback((px: number, rect: DOMRect) => {
    const plotWidth = rect.width - PLOT_LEFT - PLOT_RIGHT
    const frac = Math.min(1, Math.max(0, (px - PLOT_LEFT) / plotWidth))
    return scale.toTime(frac * scale.compressedWidth)
  }, [scale, PLOT_RIGHT])

  const onRowClick = useCallback((row: ChartRow, px: number, rect: DOMRect) => {
    const at = pxToTime(px, rect)
    if (row.agent) onSelect(row.agent, at)
    else if (row.workflow) onSelectWorkflow?.(row.workflow)
    else if (row.kind === 'orchestrator') onOrchestratorClick?.(at)
  }, [onSelect, onOrchestratorClick, onSelectWorkflow, pxToTime])
  const RowShape = useMemo(() => makeRowShape({
    onHover: setHoverRow,
    orchestratorClickable: !!onOrchestratorClick,
    onRowClick,
  }), [onRowClick, onOrchestratorClick])

  const onMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const px = e.clientX - rect.left
    setPointer({
      left: Math.max(8, Math.min(e.clientX + 14, window.innerWidth - 286)),
      top: e.clientY + 14 > window.innerHeight - 140 ? e.clientY - 14 - 120 : e.clientY + 14,
    })
    if (px >= PLOT_LEFT && px <= rect.width - PLOT_RIGHT) setCursor({ px, time: pxToTime(px, rect) })
    else setCursor(null)
  }

  const onMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0 || !wrapperRef.current) return
    const rect = wrapperRef.current.getBoundingClientRect()
    const px = e.clientX - rect.left
    if (px < PLOT_LEFT || px > rect.width - PLOT_RIGHT) return
    setDrag({ start: px, current: px })
  }

  useEffect(() => {
    if (!drag) return
    const clampPx = (rect: DOMRect, clientX: number) => Math.min(rect.width - PLOT_RIGHT, Math.max(PLOT_LEFT, clientX - rect.left))
    const move = (e: MouseEvent) => {
      const rect = wrapperRef.current?.getBoundingClientRect()
      if (!rect) return
      const px = clampPx(rect, e.clientX)
      setDrag(d => (d ? { ...d, current: px } : d))
      if (Math.abs(px - drag.start) >= DRAG_MIN_PX) suppressClick.current = true
    }
    const up = (e: MouseEvent) => {
      const rect = wrapperRef.current?.getBoundingClientRect()
      if (rect) {
        const px = clampPx(rect, e.clientX)
        if (Math.abs(px - drag.start) >= DRAG_MIN_PX) {
          onWindowChange(normalizeWindow(pxToTime(drag.start, rect), pxToTime(px, rect)))
        }
      }
      setDrag(null)
      setTimeout(() => { suppressClick.current = false }, 0)
    }
    window.addEventListener('mousemove', move)
    window.addEventListener('mouseup', up)
    return () => { window.removeEventListener('mousemove', move); window.removeEventListener('mouseup', up) }
  }, [drag, onWindowChange, pxToTime, PLOT_RIGHT])

  const height = chartHeight(rows.length)
  const onClickCapture = (e: React.MouseEvent) => {
    if (suppressClick.current) { e.stopPropagation(); e.preventDefault() }
  }

  return (
    <div
      ref={wrapperRef}
      data-flame-chart
      className="relative w-full select-none [&_.recharts-wrapper]:outline-none [&_.recharts-wrapper_*]:outline-none"
      style={{ height, minWidth: MIN_WIDTH }}
      onMouseDown={onMouseDown}
      onMouseMove={onMouseMove}
      onClickCapture={onClickCapture}
      onMouseLeave={() => { setHoverRow(null); setCursor(null) }}
    >
      <ChartBody rows={rows} scale={scale} ticks={ticks} tickLabel={tickLabel} win={zoomed ? null : win} events={events} RowTick={RowTick} RightTick={RightTick} RowShape={RowShape} rightWidth={rightWidth} />

      {drag && Math.abs(drag.current - drag.start) >= DRAG_MIN_PX && (
        <div
          className="pointer-events-none absolute inset-y-1 border-x border-primary bg-primary/15"
          style={{ left: Math.min(drag.start, drag.current), width: Math.abs(drag.current - drag.start) }}
        />
      )}
      {cursor && !drag && (
        <div className="pointer-events-none absolute inset-y-1 w-px bg-primary/70" style={{ left: cursor.px }}>
          <span className="absolute -top-0.5 left-1 rounded-sm bg-popover px-1 font-mono text-[10px] tabular-nums text-primary">
            {formatClock(cursor.time)}
          </span>
        </div>
      )}
      {hoverRow && pointer && !drag && <HoverCard row={hoverRow} left={pointer.left} top={pointer.top} cursorTime={cursor?.time ?? null} />}
    </div>
  )
}

interface ChartBodyProps {
  rows: ChartRow[]
  scale: CompressedScale
  rightWidth: number
  ticks: ReturnType<typeof clockTicks>
  tickLabel: Map<number, string>
  win: TimeWindow | null
  events: ContextEvent[]
  RowTick: (props: YAxisTickContentProps) => React.ReactElement | null
  RowShape: (props: BarShapeProps) => React.ReactElement | null
  RightTick: (props: YAxisTickContentProps) => React.ReactElement | null
}

const ChartBody = memo(function ChartBody({ rows, scale, ticks, tickLabel, win, events, RowTick, RightTick, RowShape, rightWidth }: ChartBodyProps) {
  // The wrapper's height is known and its width is at least the min width, so the first
  // render has a real size instead of Recharts' -1×-1 placeholder (which logs a warning)
  return (
      <ResponsiveContainer width="100%" height={chartHeight(rows.length)} initialDimension={{ width: MIN_WIDTH, height: chartHeight(rows.length) }}>
        {/* accessibilityLayer off: no focus outline or keyboard tooltip on click, hover is handled by the rows */}
        <ComposedChart layout="vertical" data={rows} margin={MARGIN} barCategoryGap={0} accessibilityLayer={false}>
          <XAxis
            type="number"
            height={X_AXIS_HEIGHT}
            domain={[0, scale.compressedWidth]}
            ticks={ticks.map(t => t.x)}
            tickFormatter={(v: number) => tickLabel.get(v) ?? ''}
            tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
            axisLine={{ stroke: 'var(--border)' }}
            tickLine={{ stroke: 'var(--border)' }}
            allowDataOverflow
          />
          <YAxis yAxisId="left" type="category" dataKey="key" width={LABEL_WIDTH} interval={0} tick={RowTick} axisLine={false} tickLine={false} />
          <YAxis
            yAxisId="right"
            orientation="right"
            type="category"
            dataKey="key"
            width={rightWidth}
            interval={0}
            tick={RightTick}
            axisLine={false}
            tickLine={false}
          />
          {scale.breaks.map((b, i) => (
            <ReferenceArea
              key={i}
              yAxisId="left"
              x1={b.x}
              x2={b.x + b.width}
              fill="var(--muted-foreground)"
              fillOpacity={0.08}
              stroke="var(--border)"
              strokeDasharray="3 3"
              label={{ value: '⋯', position: 'insideTop', fontSize: 11, fill: 'var(--muted-foreground)' }}
            />
          ))}
          {ticks.map(t => (
            <ReferenceArea key={`g${t.x}`} yAxisId="left" x1={t.x} x2={t.x} stroke="var(--border)" strokeOpacity={0.6} />
          ))}
          {win && (
            <ReferenceArea
              yAxisId="left"
              x1={scale.toX(win.from)}
              x2={scale.toX(win.to)}
              fill={WINDOW_COLOR}
              fillOpacity={0.1}
              stroke={WINDOW_COLOR}
              strokeOpacity={0.6}
            />
          )}
          {events.map(e => {
            const st = CONTEXT_EVENT_STYLE[e.type]
            return (
              <ReferenceLine
                key={e.uuid || e.timestamp}
                yAxisId="left"
                x={scale.toX(ms(e.timestamp))}
                stroke={st.color}
                strokeDasharray="4 3"
                strokeWidth={1.5}
                label={{ value: st.glyph, position: 'insideTopRight', fill: st.color, fontSize: 12 }}
              />
            )
          })}
          <Bar yAxisId="left" dataKey="range" shape={RowShape} background={{ fill: 'transparent' }} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
  )
})
