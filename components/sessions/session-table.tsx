'use client'

import { Fragment, useState, useMemo, useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, Search, SlidersHorizontal } from 'lucide-react'
import { SESSION_FLAGS, SessionFlagIcons, type SessionFlag } from './session-badges'
import { CopyResume } from '@/components/tap/copy-resume'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { formatCost, formatDuration, formatSpend, formatSpendToCent, formatTokens, projectDisplayName, pluralize } from '@/lib/decode'
import { metricTokens, sessionMetrics } from '@/lib/session-ledger'
import { findContinuations } from '@/lib/session-continuations'
import { ACTIVE_GAP_LIMIT_MS } from '@/lib/active-time'
import {
  DEFAULT_SESSION_TABLE_VIEW, OPTIONAL_COLUMNS, formatDayAndTime, formatTimeOfDay, groupKeepingOrder, localeUses24Hour,
  parseSessionTableView, readSessionTableView, subscribeSessionTableView, writeSessionTableView,
  type OptionalColumn, type RowDensity, type SessionGrouping,
} from '@/lib/session-table-view'
import { cn } from '@/lib/utils'
import type { SessionMetrics, SessionWithFacet, SessionsWindowSummary } from '@/types/claude'

const PAGE_SIZE = 25

type SortKey = 'start_time' | 'active_minutes' | 'total_messages' | 'estimated_cost' | 'tool_calls' | 'total_tokens'
type SortDir = 'asc' | 'desc'

interface Props {
  sessions: SessionWithFacet[]
  windowSummary?: SessionsWindowSummary
  timeWindowFilter?: ReactNode
}

interface DayTotal {
  sessions: number
  cost: number
  tokens: number
  estimated: boolean
  shares: Array<{ id: string; label: string; cost: number }>
}

interface RowMetrics {
  shown: SessionMetrics
  whole?: SessionMetrics
  agentCount: number
  estimated: boolean
}

function rowMetrics(s: SessionWithFacet): RowMetrics {
  const whole = sessionMetrics(s)
  const agentCount = s.agent_count ?? 0
  const estimated = !s.reported_cost
  return s.slice ? { shown: s.slice, whole, agentCount, estimated } : { shown: whole, agentCount, estimated }
}

const DAY_MS = 24 * 60 * 60 * 1000
function dayHeading(iso: string): string {
  const day = new Date(iso)
  const year = day.getFullYear() === new Date().getFullYear() ? undefined : 'numeric'
  const relative = relativeDay(iso)
  if (relative) return `${relative}, ${day.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year })}`
  return day.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year })
}
function relativeDay(iso: string): 'Today' | 'Yesterday' | null {
  const day = new Date(iso).toDateString()
  const today = new Date()
  if (day === today.toDateString()) return 'Today'
  if (day === new Date(today.getTime() - DAY_MS).toDateString()) return 'Yesterday'
  return null
}
const COLUMN_LABELS: Record<OptionalColumn, string> = {
  active: 'Active time',
  messages: 'Messages',
  tool_calls: 'Tool calls',
  tokens: 'Tokens',
  cost: 'Cost',
  flags: 'Flags',
}
const FIXED_COLUMNS = 2
const ACTIVITY_DAYS = 14
const noStoredView = () => null
const DENSITIES: Array<{ value: RowDensity; label: string; rows: number }> = [
  { value: 'comfortable', label: 'Comfortable', rows: 2 },
  { value: 'compact', label: 'Compact', rows: 4 },
]
const GROUPINGS: Array<{ value: SessionGrouping; label: string }> = [
  { value: 'day', label: 'Day' },
  { value: 'project', label: 'Project' },
  { value: 'none', label: 'None' },
]
const MENU_HEADING = 'text-[11px] font-semibold tracking-wide text-muted-foreground uppercase'
const MENU_CHECK = 'flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 hover:bg-muted has-disabled:cursor-not-allowed has-disabled:opacity-50 has-disabled:hover:bg-transparent'
const STICKY_HEAD = 'bg-secondary lg:sticky lg:top-16 lg:z-20 dark:bg-muted'
const CELL = 'px-3 py-2 align-top group-data-[density=compact]/body:py-1'
const DAY_CELL = 'border-y border-border bg-muted px-3 py-2 dark:bg-secondary lg:sticky lg:top-[calc(4rem+2.25rem)] lg:z-10'
const LEADING_ACCENT = 'shadow-[inset_3px_0_0_0_var(--primary)]'
const COLUMNS_BEFORE_COST: OptionalColumn[] = ['active', 'messages', 'tool_calls', 'tokens']
const localDay = (iso: string) => new Date(iso).toDateString()

type FilterFlag = Extract<SessionFlag, 'compacted' | 'agents' | 'mcp'>
const FILTERS: FilterFlag[] = ['compacted', 'agents', 'mcp']
const FILTER_PRESSED: Record<FilterFlag, string> = {
  compacted: 'aria-pressed:border-tap-warn/50 aria-pressed:bg-tap-warn/10 aria-pressed:hover:bg-tap-warn/15 dark:aria-pressed:border-tap-warn/70 dark:aria-pressed:bg-tap-warn/20 dark:aria-pressed:hover:bg-tap-warn/25',
  agents: 'aria-pressed:border-tap-series-4/50 aria-pressed:bg-tap-series-4/10 aria-pressed:hover:bg-tap-series-4/15 dark:aria-pressed:border-tap-series-4/70 dark:aria-pressed:bg-tap-series-4/20 dark:aria-pressed:hover:bg-tap-series-4/25',
  mcp: 'aria-pressed:border-tap-series-2/50 aria-pressed:bg-tap-series-2/10 aria-pressed:hover:bg-tap-series-2/15 dark:aria-pressed:border-tap-series-2/70 dark:aria-pressed:bg-tap-series-2/20 dark:aria-pressed:hover:bg-tap-series-2/25',
}
const HAS_FLAG: Record<FilterFlag, (s: SessionWithFacet) => boolean | undefined> = {
  compacted: s => s.has_compaction,
  agents: s => s.uses_task_agent,
  mcp: s => s.uses_mcp,
}

function SortHeader({
  label, title, k, sortKey, sortDir, onSort, align = 'right', className,
}: {
  label: string
  title?: string
  k: SortKey
  sortKey: SortKey
  sortDir: SortDir
  onSort: (k: SortKey) => void
  align?: 'left' | 'right'
  className?: string
}) {
  const active = sortKey === k
  const Icon = !active ? ArrowUpDown : sortDir === 'desc' ? ArrowDown : ArrowUp
  return (
    <th
      scope="col"
      aria-sort={active ? (sortDir === 'desc' ? 'descending' : 'ascending') : 'none'}
      className={cn('px-3 py-2', STICKY_HEAD, align === 'right' ? 'text-right' : 'text-left', className)}
    >
      <button
        type="button"
        title={title}
        aria-label={title}
        onClick={() => onSort(k)}
        className={cn(
          'group/sort relative inline-flex items-center gap-1 text-[12px] font-semibold whitespace-nowrap transition-colors',
          active ? 'text-foreground hover:text-primary' : 'text-muted-foreground hover:text-foreground',
        )}
      >
        {label}
        <Icon
          className={cn(
            'size-3 transition-opacity',
            align === 'right' && 'absolute right-full top-1/2 mr-1 -translate-y-1/2',
            !active && 'opacity-0 group-hover/sort:opacity-60 group-focus-visible/sort:opacity-60',
          )}
          aria-hidden
        />
      </button>
    </th>
  )
}

export function SessionTable({ sessions, windowSummary, timeWindowFilter }: Props) {
  const storedView = useSyncExternalStore(subscribeSessionTableView, readSessionTableView, noStoredView)
  const view = useMemo(() => parseSessionTableView(storedView), [storedView])
  const shows = view.columns
  const hour24 = view.clock === 'locale' ? localeUses24Hour() : view.clock === '24h'
  const columnCount = FIXED_COLUMNS + OPTIONAL_COLUMNS.filter(c => shows[c]).length
  const columnsBeforeCost = FIXED_COLUMNS + COLUMNS_BEFORE_COST.filter(c => shows[c]).length
  const timeOfDay = (iso: string) => formatTimeOfDay(iso, hour24)
  const dayAndTime = (iso: string) => formatDayAndTime(iso, hour24)
  const [sortKey, setSortKey] = useState<SortKey>('start_time')
  const [sortDir, setSortDir] = useState<SortDir>('desc')
  const [page, setPage] = useState(1)
  const [filters, setFilters] = useState<Record<FilterFlag, boolean>>({ compacted: false, agents: false, mcp: false })
  const [search, setSearch] = useState('')
  const [focusedIdx, setFocusedIdx] = useState<number | null>(null)
  const [collapsedDays, setCollapsedDays] = useState<ReadonlySet<string>>(new Set())
  const [highlightedSession, setHighlightedSession] = useState<string | null>(null)
  const tableRef = useRef<HTMLTableElement>(null)
  const dayToReveal = useRef<string | null>(null)
  const rowRefs = useRef<(HTMLTableRowElement | null)[]>([])
  const router = useRouter()

  const filtered = useMemo(() => {
    let s = sessions
    for (const f of FILTERS) if (filters[f]) s = s.filter(HAS_FLAG[f])
    if (search) {
      const q = search.toLowerCase()
      s = s.filter(x =>
        x.project_path?.toLowerCase().includes(q) ||
        x.first_prompt?.toLowerCase().includes(q) ||
        x.ai_title?.toLowerCase().includes(q) ||
        x.slug?.toLowerCase().includes(q)
      )
    }
    return s
  }, [sessions, filters, search])

  const metrics = useMemo(() => {
    const m = new Map<string, RowMetrics>()
    for (const s of sessions) m.set(s.session_id, rowMetrics(s))
    return m
  }, [sessions])

  const continues = useMemo(() => findContinuations(sessions), [sessions])

  const sorted = useMemo(() => {
    const value = (s: SessionWithFacet): number => {
      const m = metrics.get(s.session_id)!
      switch (sortKey) {
        case 'start_time': return new Date(s.start_time).getTime()
        case 'active_minutes': return m.shown.active_minutes
        case 'total_messages': return messages(m.shown)
        case 'tool_calls': return m.shown.orchestrator_tool_calls
        case 'total_tokens': return metricTokens(m.shown)
        case 'estimated_cost': return m.shown.estimated_cost
      }
    }
    return [...filtered].sort((a, b) => {
      const av = value(a), bv = value(b)
      return sortDir === 'desc' ? bv - av : av - bv
    })
  }, [filtered, metrics, sortKey, sortDir])

  const grouping: Exclude<SessionGrouping, 'none'> | null =
    view.groupBy === 'project' ? 'project' : view.groupBy === 'day' && sortKey === 'start_time' ? 'day' : null
  const ordered = useMemo(
    () => (grouping === 'project' ? groupKeepingOrder(sorted, s => s.project_path ?? '') : sorted),
    [sorted, grouping],
  )
  const groupOf = (s: SessionWithFacet) => (grouping === 'project' ? s.project_path ?? '' : localDay(s.start_time))
  const showsCostBars = view.costBars && shows.cost

  const totalPages = Math.ceil(ordered.length / PAGE_SIZE)
  const paginated = ordered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

  useEffect(() => {
    function handler(e: KeyboardEvent) {
      const el = document.activeElement
      const tag = el?.tagName.toLowerCase()
      if (tag === 'input' || tag === 'textarea' || (el as HTMLElement)?.isContentEditable) return

      if (e.key === 'j') {
        e.preventDefault()
        setFocusedIdx(i => {
          const next = i === null ? 0 : Math.min(i + 1, paginated.length - 1)
          rowRefs.current[next]?.scrollIntoView({ block: 'nearest' })
          return next
        })
      } else if (e.key === 'k') {
        e.preventDefault()
        setFocusedIdx(i => {
          const next = i === null ? 0 : Math.max(i - 1, 0)
          rowRefs.current[next]?.scrollIntoView({ block: 'nearest' })
          return next
        })
      } else if (e.key === 'Enter' && focusedIdx !== null) {
        const s = paginated[focusedIdx]
        if (s) router.push(`/sessions/${s.session_id}`)
      } else if (e.key === 'Escape' && focusedIdx !== null) {
        setFocusedIdx(null)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [focusedIdx, paginated, router])

  function toggleSort(key: SortKey) {
    if (sortKey === key) setSortDir(d => d === 'desc' ? 'asc' : 'desc')
    else { setSortKey(key); setSortDir('desc') }
    setPage(1)
    setFocusedIdx(null)
  }

  const groupByDay = grouping === 'day'
  const highestCost = Math.max(0, ...paginated.map(s => metrics.get(s.session_id)!.shown.estimated_cost))

  function filterByProject(name: string) {
    setSearch(name)
    setPage(1)
    setFocusedIdx(null)
  }

  function revealDay(day: string) {
    tableRef.current?.querySelector(`[data-day="${day}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' })
  }

  function jumpToDay(day: string) {
    const index = ordered.findIndex(s => localDay(s.start_time) === day)
    if (index === -1) return
    const target = Math.floor(index / PAGE_SIZE) + 1
    setCollapsedDays(prev => {
      const next = new Set(prev)
      next.delete(day)
      return next
    })
    setFocusedIdx(null)
    if (target === page) {
      revealDay(day)
      return
    }
    dayToReveal.current = day
    setPage(target)
  }

  function toggleDay(day: string) {
    setCollapsedDays(prev => {
      const next = new Set(prev)
      if (!next.delete(day)) next.add(day)
      return next
    })
  }

  const dayTotals = useMemo(() => {
    const totals = new Map<string, DayTotal>()
    for (const s of ordered) {
      const m = metrics.get(s.session_id)!
      const day = grouping === 'project' ? s.project_path ?? '' : localDay(s.start_time)
      const t = totals.get(day) ?? { sessions: 0, cost: 0, tokens: 0, estimated: false, shares: [] }
      t.sessions += 1
      t.cost += m.shown.estimated_cost
      t.tokens += metricTokens(m.shown)
      t.shares.push({ id: s.session_id, label: projectDisplayName(s.project_path ?? ''), cost: m.shown.estimated_cost })
      t.estimated ||= m.estimated
      totals.set(day, t)
    }
    return totals
  }, [ordered, metrics, grouping])
  const filteredOut = filtered.length !== sessions.length
  const highestDayCost = Math.max(0, ...paginated.map(s => dayTotals.get(groupOf(s))?.cost ?? 0))

  useEffect(() => {
    if (!dayToReveal.current) return
    tableRef.current?.querySelector(`[data-day="${dayToReveal.current}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' })
    dayToReveal.current = null
  }, [page])

  return (
    <div className="space-y-3">
      <TooltipProvider delayDuration={100}>
      {view.activityStrip && groupByDay && <ActivityStrip dayTotals={dayTotals} onJump={jumpToDay} />}
      <div className="overflow-clip rounded-xl border border-border bg-card">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-3 py-2 dark:bg-muted">
          <div className="relative w-64 max-w-full">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              type="search"
              aria-label="Filter sessions by project or prompt"
              placeholder="Filter by project or prompt…"
              value={search}
              onChange={e => { setSearch(e.target.value); setPage(1); setFocusedIdx(null) }}
              className="h-8 bg-background pl-8 text-[13px] dark:bg-background"
            />
          </div>
          {timeWindowFilter}
          <div role="group" aria-label="Only sessions flagged" className="flex flex-wrap items-center gap-2">
            {FILTERS.map(f => {
              const { icon: Icon, label, description, ink } = SESSION_FLAGS[f]
              return (
                <Button
                  key={f}
                  type="button"
                  variant="outline"
                  size="xs"
                  aria-pressed={filters[f]}
                  title={description}
                  onClick={() => { setFilters(prev => ({ ...prev, [f]: !prev[f] })); setPage(1); setFocusedIdx(null) }}
                  className={cn('h-7 rounded-full px-2.5 text-[12px] text-muted-foreground shadow-none aria-pressed:font-semibold aria-pressed:text-foreground dark:bg-card dark:hover:bg-accent', FILTER_PRESSED[f])}
                >
                  <Icon className={cn('size-3.5', ink)} aria-hidden />
                  {label}
                </Button>
              )
            })}
          </div>
          <span className="ml-auto text-[12px] text-muted-foreground" aria-live="polite">
            {windowSummary ? (
              <>
                <span className="text-foreground [font-variant-numeric:tabular-nums]">{formatTokens(windowSummary.tokens)}</span> tokens ·{' '}
                <span className="text-foreground [font-variant-numeric:tabular-nums]">{formatSpend(windowSummary.cost)}</span> in this time window
                {filteredOut && <> · {filtered.length.toLocaleString()} of {sessions.length.toLocaleString()} match</>}
              </>
            ) : (
              filteredOut && <>{filtered.length.toLocaleString()} of {sessions.length.toLocaleString()} match</>
            )}
          </span>
          <Popover>
            <PopoverTrigger asChild>
              <Button type="button" variant="ghost" size="sm" className="h-8 gap-1.5 px-2 text-[12px] font-normal text-muted-foreground hover:text-foreground">
                <SlidersHorizontal className="size-3.5" aria-hidden />
                View
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-72 p-0 text-[13px]">
              <div className="flex items-center justify-between border-b border-border py-2 pr-2 pl-4">
                <span className="font-semibold">Display options</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="text-muted-foreground hover:text-foreground"
                  onClick={() => writeSessionTableView(DEFAULT_SESSION_TABLE_VIEW)}
                >
                  Reset
                </Button>
              </div>
              <div className="flex flex-col gap-2 border-b border-border p-4">
                <span className={MENU_HEADING}>Layout</span>
                <div role="group" aria-label="Row density" className="grid grid-cols-2 gap-2">
                  {DENSITIES.map(d => (
                    <button
                      key={d.value}
                      type="button"
                      aria-pressed={view.density === d.value}
                      onClick={() => writeSessionTableView({ ...view, density: d.value })}
                      className="flex flex-col gap-2 rounded-md border border-border p-2 text-left text-[12px] text-muted-foreground transition-colors hover:bg-muted aria-pressed:border-primary aria-pressed:bg-primary/10 aria-pressed:text-foreground"
                    >
                      <span aria-hidden className="flex h-8 flex-col justify-between">
                        {Array.from({ length: d.rows }, (_, row) => (
                          <span key={row} className="flex flex-col gap-0.5">
                            <span className="h-0.5 w-3/5 rounded-full bg-foreground/50" />
                            {d.rows === 2 && <span className="h-0.5 w-4/5 rounded-full bg-foreground/20" />}
                          </span>
                        ))}
                      </span>
                      {d.label}
                    </button>
                  ))}
                </div>
                <div className="flex items-center justify-between gap-2 pt-1">
                  <span>Group by</span>
                  <div role="group" aria-label="Group by" className="inline-flex rounded-md bg-muted p-0.5">
                    {GROUPINGS.map(g => (
                      <button
                        key={g.value}
                        type="button"
                        aria-pressed={view.groupBy === g.value}
                        onClick={() => { writeSessionTableView({ ...view, groupBy: g.value }); setPage(1); setFocusedIdx(null) }}
                        className="rounded-sm px-2 py-1 text-[12px] text-muted-foreground transition-colors hover:text-foreground aria-pressed:bg-card aria-pressed:font-medium aria-pressed:text-foreground"
                      >
                        {g.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <fieldset className="border-b border-border px-2 py-3">
                <legend className="sr-only">Visible columns</legend>
                <div className="flex items-baseline justify-between px-2 pb-1">
                  <span className={MENU_HEADING}>Visible columns</span>
                  <span className="text-[11px] text-muted-foreground [font-variant-numeric:tabular-nums]">
                    {OPTIONAL_COLUMNS.filter(c => shows[c]).length} of {OPTIONAL_COLUMNS.length}
                  </span>
                </div>
                <div className="grid grid-cols-2">
                  {OPTIONAL_COLUMNS.map(column => (
                    <label key={column} className={MENU_CHECK}>
                      <input
                        type="checkbox"
                        className="size-3.5 accent-primary"
                        checked={shows[column]}
                        onChange={e => writeSessionTableView({ ...view, columns: { ...shows, [column]: e.target.checked } })}
                      />
                      {COLUMN_LABELS[column]}
                    </label>
                  ))}
                </div>
              </fieldset>
              <fieldset className="px-2 py-3">
                <legend className="sr-only">Display</legend>
                <div className={cn(MENU_HEADING, 'px-2 pb-1')}>Display</div>
                {([
                  ['Cost visualization', showsCostBars, !shows.cost, (on: boolean) => ({ ...view, costBars: on })],
                  ['Activity navigator', view.activityStrip, false, (on: boolean) => ({ ...view, activityStrip: on })],
                  ['24-hour time', hour24, false, (on: boolean) => ({ ...view, clock: on ? '24h' as const : '12h' as const })],
                ] as const).map(([label, checked, disabled, next]) => (
                  <label key={label} className={MENU_CHECK}>
                    <input
                      type="checkbox"
                      className="size-3.5 accent-primary"
                      checked={checked}
                      disabled={disabled}
                      onChange={e => writeSessionTableView(next(e.target.checked))}
                    />
                    {label}
                  </label>
                ))}
              </fieldset>
            </PopoverContent>
          </Popover>
        </div>
        <div className="max-lg:overflow-x-auto">
          <table ref={tableRef} className="w-full min-w-176 table-fixed text-[13px]">
            <thead>
              <tr>
                <SortHeader label={groupByDay ? 'Time' : 'Started'} k="start_time" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="left" className={groupByDay ? (hour24 ? 'w-16' : 'w-22') : (hour24 ? 'w-28' : 'w-32')} />
                <th scope="col" className={cn('px-3 py-2 text-left text-[12px] font-semibold text-muted-foreground', STICKY_HEAD)}>Session</th>
                {shows.active && <SortHeader label="Active" k="active_minutes" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="w-18" />}
                {shows.messages && <SortHeader label="Msgs" title="Messages" k="total_messages" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="w-16" />}
                {shows.tool_calls && <SortHeader label="Tool calls" k="tool_calls" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="w-24" />}
                {shows.tokens && <SortHeader label="Tokens" k="total_tokens" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="w-19" />}
                {shows.cost && <SortHeader label="Cost" k="estimated_cost" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} className="w-26" />}
                {shows.flags && <th scope="col" className={cn('w-28 px-3 py-2 text-left text-[12px] font-semibold text-muted-foreground', STICKY_HEAD)}>Flags</th>}
              </tr>
            </thead>
            <tbody className="group/body" data-density={view.density}>
              {paginated.map((s, i) => {
                const m = metrics.get(s.session_id)!
                const projectName = projectDisplayName(s.project_path ?? '')
                const sessionTitle = s.ai_title || s.first_prompt
                const newDay = grouping !== null && (i === 0 || groupOf(paginated[i - 1]) !== groupOf(s))
                const earlier = continues.get(s.session_id)
                const day = groupOf(s)
                const dayTotal = newDay ? dayTotals.get(day) : undefined
                const collapsed = grouping !== null && collapsedDays.has(day)
                const costShare = highestCost > 0 ? m.shown.estimated_cost / highestCost : 0

                return (
                  <Fragment key={s.session_id}>
                  {newDay && (
                    <tr data-day={day} className="scroll-mt-28">
                      <th
                        scope="colgroup"
                        colSpan={shows.cost ? columnsBeforeCost : columnCount}
                        className={cn(DAY_CELL, 'text-left font-normal', groupByDay && relativeDay(s.start_time) === 'Today' && LEADING_ACCENT)}
                      >
                        <div className="flex items-center gap-4">
                          <button
                            type="button"
                            aria-expanded={!collapsed}
                            onClick={() => toggleDay(day)}
                            className="-mx-1 flex min-w-0 items-center gap-2 rounded-sm px-1 text-left outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
                          >
                            <ChevronDown className={cn('size-3.5 shrink-0 text-muted-foreground transition-transform duration-150', collapsed && '-rotate-90')} aria-hidden />
                            <span className="min-w-0">
                              <span className="block truncate text-[14px] leading-5 font-semibold text-foreground">{groupByDay ? dayHeading(s.start_time) : projectName}</span>
                              {dayTotal && (
                                <span className="block text-[12px] leading-4 text-muted-foreground [font-variant-numeric:tabular-nums]">
                                  {dayTotal.sessions.toLocaleString()} {pluralize(dayTotal.sessions, 'session')} · {formatTokens(dayTotal.tokens)} tokens
                                </span>
                              )}
                            </span>
                          </button>
                          {dayTotal && showsCostBars && dayTotal.cost > 0 && (
                            <span className="ml-auto">
                              <DayCostShares
                                shares={dayTotal.shares}
                                share={highestDayCost > 0 ? dayTotal.cost / highestDayCost : 0}
                                onHighlight={setHighlightedSession}
                              />
                            </span>
                          )}
                        </div>
                      </th>
                      {shows.cost && (
                        <td className={cn(DAY_CELL, 'text-right align-middle font-semibold whitespace-nowrap text-foreground [font-variant-numeric:tabular-nums]')}>
                          {dayTotal && <>{dayTotal.estimated ? '~' : ''}{formatSpendToCent(dayTotal.cost)}</>}
                        </td>
                      )}
                      {shows.cost && shows.flags && <td className={DAY_CELL} />}
                    </tr>
                  )}
                  {!collapsed && (
                  <tr
                    ref={el => { rowRefs.current[i] = el }}
                    data-focused={i === focusedIdx || undefined}
                    onClick={e => {
                      if ((e.target as HTMLElement).closest('a, button')) return
                      router.push(`/sessions/${s.session_id}`)
                    }}
                    className={cn(
                      'group/row cursor-pointer border-b border-border/60 transition-colors last:border-0 hover:bg-muted dark:hover:bg-accent',
                      i === focusedIdx && 'bg-primary/10 shadow-[inset_3px_0_0_0_var(--primary)] hover:bg-primary/10',
                      s.session_id === highlightedSession && 'bg-primary/10',
                    )}
                  >
                    <td className={cn(CELL, 'text-muted-foreground [font-variant-numeric:tabular-nums] whitespace-nowrap')}>
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <span>{groupByDay ? timeOfDay(s.start_time) : dayAndTime(s.start_time)}</span>
                        </TooltipTrigger>
                        <TooltipContent side="right" className="text-xs">
                          {dayAndTime(s.start_time)} → {dayAndTime(s.last_activity ?? s.start_time)}
                        </TooltipContent>
                      </Tooltip>
                      {s.slice?.partial && (
                        <Tooltip>
                          <TooltipTrigger asChild>
                            <span className="mt-0.5 block w-fit px-1 rounded-sm text-[10px] uppercase tracking-wider bg-muted text-muted-foreground cursor-help">partial</span>
                          </TooltipTrigger>
                          <TooltipContent side="right" className="text-xs">
                            Session extends outside the time window; metrics count only the turns inside it
                          </TooltipContent>
                        </Tooltip>
                      )}
                    </td>
                    <td className={cn(CELL, 'relative')}>
                      <div className="flex items-start gap-2.5">
                        <div className="min-w-0 flex-auto group-data-[density=compact]/body:flex group-data-[density=compact]/body:items-baseline group-data-[density=compact]/body:gap-2">
                          <button
                            type="button"
                            onClick={() => filterByProject(projectName)}
                            title={`Show only ${projectName} sessions (${s.project_path ?? ''})`}
                            className="block max-w-full shrink-0 truncate text-left font-semibold text-foreground underline-offset-2 hover:underline"
                          >
                            {projectName}
                          </button>
                          <Link
                            href={`/sessions/${s.session_id}`}
                            className="block truncate text-[12px] text-muted-foreground/85 transition-colors group-hover/row:text-foreground dark:text-muted-foreground"
                            title={sessionTitle}
                          >
                            {sessionTitle || 'Untitled session'}
                          </Link>
                          {earlier && (
                            <p className="text-[12px] text-muted-foreground group-data-[density=compact]/body:hidden">
                              Continues{' '}
                              <Link href={`/sessions/${earlier}`} className="underline underline-offset-2 hover:text-foreground">
                                an earlier session
                              </Link>{' '}
                              (resumed or forked), so their first messages are the same
                            </p>
                          )}
                        </div>
                        <CopyResume
                          sessionId={s.session_id}
                          title={sessionTitle || projectName}
                          className="pointer-events-none absolute top-1 right-2 border border-border bg-card opacity-0 shadow-xs hover:bg-accent dark:hover:bg-muted focus-visible:pointer-events-auto focus-visible:opacity-100 group-hover/row:pointer-events-auto group-hover/row:opacity-100 group-data-focused/row:pointer-events-auto group-data-focused/row:opacity-100"
                        />
                      </div>
                    </td>
                    {shows.active && (
                      <td className={cn(CELL, 'text-right text-muted-foreground [font-variant-numeric:tabular-nums] whitespace-nowrap')}>
                        <ActiveCell metrics={m} />
                      </td>
                    )}
                    {shows.messages && (
                      <td className={cn(CELL, 'text-right text-muted-foreground [font-variant-numeric:tabular-nums]')}>
                        <SlicedValue value={messages(m.shown).toLocaleString()} whole={m.whole && messages(m.whole).toLocaleString()} />
                      </td>
                    )}
                    {shows.tool_calls && (
                      <td className={cn(CELL, 'text-right text-muted-foreground [font-variant-numeric:tabular-nums]')}>
                        <SlicedValue value={m.shown.orchestrator_tool_calls.toLocaleString()} whole={m.whole && m.whole.orchestrator_tool_calls.toLocaleString()} />
                      </td>
                    )}
                    {shows.tokens && (
                      <td className={cn(CELL, 'text-right text-muted-foreground [font-variant-numeric:tabular-nums]')}>
                        <TokensCell metrics={m} />
                      </td>
                    )}
                    {shows.cost && (
                      <td className={cn(CELL, 'text-right font-medium text-foreground [font-variant-numeric:tabular-nums] whitespace-nowrap')}>
                        <SessionCostCell metrics={m} />
                        {showsCostBars && (
                          <span aria-hidden className="mt-1 block h-0.75 overflow-hidden rounded-full bg-foreground/8 group-data-[density=compact]/body:mt-0.5">
                            <span className="block h-full rounded-full bg-primary/80" style={{ width: `${costShare * 100}%` }} />
                          </span>
                        )}
                      </td>
                    )}
                    {shows.flags && (
                      <td className={CELL}>
                        <SessionFlagIcons
                          has_compaction={s.has_compaction}
                          uses_task_agent={s.uses_task_agent}
                          uses_mcp={s.uses_mcp}
                          uses_web_search={s.uses_web_search}
                          uses_web_fetch={s.uses_web_fetch}
                          has_thinking={s.has_thinking}
                          thinking="when-missing"
                        />
                      </td>
                    )}
                  </tr>
                  )}
                  </Fragment>
                )
              })}
              {paginated.length === 0 && (
                <tr>
                  <td colSpan={columnCount} className="px-3 py-8 text-center text-muted-foreground text-[13px]">
                    No sessions match filters
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      </TooltipProvider>

      <p className="text-[12px] text-muted-foreground">
        Costs marked ~ are estimated from token counts and the rate table; the others are what Claude Code reported.
        Active time leaves out pauses longer than {ACTIVE_GAP_LIMIT_MS / 60_000} minutes.
      </p>
      {totalPages > 1 && (
        <div className="flex items-center justify-between text-[13px]">
          <span className="text-muted-foreground">
            Page {page} of {totalPages} · {ordered.length.toLocaleString()} {pluralize(ordered.length, 'session')}
          </span>
          <div className="flex gap-1">
            <button
              onClick={() => { setPage(p => Math.max(1, p - 1)); setFocusedIdx(null) }}
              disabled={page === 1}
              className="px-2 py-1 rounded-sm border border-border text-muted-foreground enabled:hover:text-foreground enabled:hover:border-primary/40 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              ←
            </button>
            {(() => {
              const maxVisible = Math.min(5, totalPages)
              const startPage = Math.max(1, Math.min(page - 2, totalPages - maxVisible + 1))
              const numPages = Math.min(maxVisible, totalPages - startPage + 1)
              const pages = Array.from({ length: numPages }, (_, i) => startPage + i)
              return pages.map((p) => (
                <button
                  key={p}
                  onClick={() => { setPage(p); setFocusedIdx(null) }}
                  className={`px-2 py-1 rounded-sm border transition-colors ${p === page ? 'border-primary text-primary' : 'border-border text-muted-foreground hover:text-foreground hover:border-primary/40'}`}
                >
                  {p}
                </button>
              ))
            })()}
            <button
              onClick={() => { setPage(p => Math.min(totalPages, p + 1)); setFocusedIdx(null) }}
              disabled={page === totalPages}
              className="px-2 py-1 rounded-sm border border-border text-muted-foreground enabled:hover:text-foreground enabled:hover:border-primary/40 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              →
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function DayCostShares({ shares, share, onHighlight }: { shares: DayTotal['shares']; share: number; onHighlight: (id: string | null) => void }) {
  return (
    <span
      role="img"
      aria-label="This day's cost against the most expensive day shown, split by session"
      className="hidden w-48 justify-end lg:flex"
      onMouseLeave={() => onHighlight(null)}
    >
      <span className="flex h-1.5 min-w-1 gap-px overflow-hidden rounded-full" style={{ width: `${share * 100}%` }}>
        {shares.map(s => (
          <span
            key={s.id}
            title={`${s.label} · ${formatSpendToCent(s.cost)}`}
            onMouseEnter={() => onHighlight(s.id)}
            className="min-w-px bg-primary/60 transition-colors hover:bg-primary"
            style={{ flexGrow: s.cost, flexBasis: 0 }}
          />
        ))}
      </span>
    </span>
  )
}

function ActivityStrip({ dayTotals, onJump }: { dayTotals: Map<string, DayTotal>; onJump: (day: string) => void }) {
  const today = new Date()
  const days = Array.from({ length: ACTIVITY_DAYS }, (_, i) => {
    const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (ACTIVITY_DAYS - 1 - i))
    return { date, key: date.toDateString(), total: dayTotals.get(date.toDateString()) }
  })
  const highest = Math.max(0, ...days.map(d => d.total?.cost ?? 0))
  return (
    <nav aria-label="Daily cost, last 14 days" className="flex items-stretch gap-1 rounded-xl border border-border bg-card p-2">
      {days.map(({ date, key, total }) => (
        <button
          key={key}
          type="button"
          disabled={!total}
          onClick={() => onJump(key)}
          title={total ? `${total.sessions} ${pluralize(total.sessions, 'session')} · ${formatSpendToCent(total.cost)}. Jump to this day` : 'No sessions'}
          className="group/day flex min-w-0 flex-1 flex-col items-center gap-1 rounded-md px-1 py-1.5 text-[11px] text-muted-foreground transition-colors enabled:hover:bg-muted disabled:opacity-50"
        >
          <span>{date.toLocaleDateString('en-US', { weekday: 'short' })}</span>
          <span className="text-[13px] font-semibold text-foreground [font-variant-numeric:tabular-nums]">{date.getDate()}</span>
          <span aria-hidden className="flex h-6 w-full items-end justify-center">
            <span
              className="block w-3 min-h-px rounded-xs bg-primary/60 transition-colors group-hover/day:bg-primary"
              style={{ height: `${highest > 0 && total ? (total.cost / highest) * 100 : 0}%` }}
            />
          </span>
          <span className="[font-variant-numeric:tabular-nums]">{total ? formatSpend(total.cost) : '—'}</span>
        </button>
      ))}
    </nav>
  )
}

const HINT = 'cursor-help underline decoration-dotted decoration-transparent underline-offset-2 group-hover/row:decoration-muted-foreground group-data-focused/row:decoration-muted-foreground'

function SlicedValue({ value, whole }: { value: string; whole?: string }) {
  if (whole === undefined || whole === value) return <>{value}</>
  return (
    <Tooltip>
      <TooltipTrigger asChild><span className={HINT}>{value}</span></TooltipTrigger>
      <TooltipContent side="left" className="text-xs">whole session {whole}</TooltipContent>
    </Tooltip>
  )
}

function messages(m: SessionMetrics): number {
  return m.user_message_count + m.orchestrator_assistant_message_count
}

function tokenBreakdown(m: SessionMetrics): string {
  return `in ${formatTokens(m.input_tokens)} · out ${formatTokens(m.output_tokens)} · cache read ${formatTokens(m.cache_read_input_tokens)} · cache write ${formatTokens(m.cache_creation_input_tokens)}`
}

function TokensCell({ metrics: m }: { metrics: RowMetrics }) {
  const tokens = metricTokens(m.shown)
  const wholeTokens = m.whole && metricTokens(m.whole)
  return (
    <Tooltip>
      <TooltipTrigger asChild><span className={HINT}>{formatTokens(tokens)}</span></TooltipTrigger>
      <TooltipContent side="left" className="font-mono text-xs">
        <div>{tokenBreakdown(m.shown)}</div>
        {m.whole && wholeTokens !== tokens && (
          <div className="mt-1 text-muted-foreground">whole session {formatTokens(wholeTokens!)} · {tokenBreakdown(m.whole)}</div>
        )}
      </TooltipContent>
    </Tooltip>
  )
}

function SessionCostCell({ metrics: m }: { metrics: RowMetrics }) {
  const total = m.shown.estimated_cost
  const agents = m.shown.agents_cost
  const agentCount = m.agentCount
  const wholeDiffers = m.whole !== undefined && m.whole.estimated_cost !== total
  const shown = `${m.estimated ? '~' : ''}${formatSpendToCent(total)}`
  if (agentCount === 0 && !wholeDiffers && !m.estimated) return <>{shown}</>
  const orchestrator = Math.max(0, total - agents)
  return (
    <Tooltip>
      <TooltipTrigger asChild><span className={HINT}>{shown}</span></TooltipTrigger>
      <TooltipContent side="left" className="font-mono text-xs">
        {m.estimated && <div className={agentCount > 0 || wholeDiffers ? 'mb-1' : ''}>estimate: Claude Code reported no cost for the whole session</div>}
        {agentCount > 0 && <div>orchestrator {formatCost(orchestrator)} · agents {formatCost(agents)} · {agentCount} agent{agentCount === 1 ? '' : 's'}</div>}
        {wholeDiffers && <div className={agentCount > 0 ? 'mt-1 text-muted-foreground' : ''}>whole session {formatCost(m.whole!.estimated_cost)}</div>}
      </TooltipContent>
    </Tooltip>
  )
}

function ActiveCell({ metrics: m }: { metrics: RowMetrics }) {
  const active = formatDuration(m.shown.active_minutes)
  const open = formatDuration(m.shown.duration_minutes)
  const wholeActive = m.whole && formatDuration(m.whole.active_minutes)
  if (open === active && (wholeActive === undefined || wholeActive === active)) return <>{active}</>
  return (
    <Tooltip>
      <TooltipTrigger asChild><span className={HINT}>{active}</span></TooltipTrigger>
      <TooltipContent side="left" className="text-xs">
        <div>Open for {open}, from first to last message</div>
        {wholeActive !== undefined && wholeActive !== active && <div className="mt-1 text-muted-foreground">whole session {wholeActive} active</div>}
      </TooltipContent>
    </Tooltip>
  )
}
