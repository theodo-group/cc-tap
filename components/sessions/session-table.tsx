'use client'

import { Fragment, useState, useMemo, useEffect, useRef, useSyncExternalStore, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowDown, ArrowUp, ArrowUpDown, ListFilter, SlidersHorizontal } from 'lucide-react'
import { SESSION_FLAGS, SessionBadges, type SessionFlag } from './session-badges'
import { CopyResume } from '@/components/tap/copy-resume'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { formatCost, formatDuration, formatSpend, formatTokens, projectDisplayName, pluralize } from '@/lib/decode'
import { metricTokens, sessionMetrics } from '@/lib/session-ledger'
import { findContinuations } from '@/lib/session-continuations'
import { ACTIVE_GAP_LIMIT_MS } from '@/lib/active-time'
import {
  OPTIONAL_COLUMNS, formatDayAndTime, formatTimeOfDay, localeUses24Hour, parseSessionTableView,
  readSessionTableView, subscribeSessionTableView, writeSessionTableView, type OptionalColumn,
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
  estimated: boolean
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
const dayHeading = (iso: string) => new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
function relativeDay(iso: string): 'Today' | 'Yesterday' | null {
  const day = new Date(iso).toDateString()
  const today = new Date()
  if (day === today.toDateString()) return 'Today'
  if (day === new Date(today.getTime() - DAY_MS).toDateString()) return 'Yesterday'
  return null
}
const COLUMN_LABELS: Record<OptionalColumn, string> = {
  active: 'Active',
  messages: 'Messages',
  tool_calls: 'Tool calls',
  tokens: 'Tokens',
  cost: 'Cost',
  flags: 'Flags',
}
const FIXED_COLUMNS = 2
const noStoredView = () => null
const localDay = (iso: string) => new Date(iso).toDateString()

type FilterFlag = Extract<SessionFlag, 'compacted' | 'agents' | 'mcp'>
const FILTERS: FilterFlag[] = ['compacted', 'agents', 'mcp']
const FILTER_PRESSED: Record<FilterFlag, string> = {
  compacted: 'aria-pressed:border-tap-warn/50 aria-pressed:bg-tap-warn/10 aria-pressed:hover:bg-tap-warn/15 dark:aria-pressed:border-tap-warn/60 dark:aria-pressed:bg-tap-warn/15 dark:aria-pressed:hover:bg-tap-warn/20',
  agents: 'aria-pressed:border-tap-series-4/50 aria-pressed:bg-tap-series-4/10 aria-pressed:hover:bg-tap-series-4/15 dark:aria-pressed:border-tap-series-4/60 dark:aria-pressed:bg-tap-series-4/15 dark:aria-pressed:hover:bg-tap-series-4/20',
  mcp: 'aria-pressed:border-tap-series-2/50 aria-pressed:bg-tap-series-2/10 aria-pressed:hover:bg-tap-series-2/15 dark:aria-pressed:border-tap-series-2/60 dark:aria-pressed:bg-tap-series-2/15 dark:aria-pressed:hover:bg-tap-series-2/20',
}
const HAS_FLAG: Record<FilterFlag, (s: SessionWithFacet) => boolean | undefined> = {
  compacted: s => s.has_compaction,
  agents: s => s.uses_task_agent,
  mcp: s => s.uses_mcp,
}

function SortHeader({
  label, k, sortKey, sortDir, onSort, align = 'right', className,
}: {
  label: string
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
      className={cn('px-3 py-2', align === 'right' ? 'text-right' : 'text-left', className)}
    >
      <button
        type="button"
        onClick={() => onSort(k)}
        className={cn(
          'group/sort inline-flex items-center gap-1 text-[12px] font-semibold whitespace-nowrap transition-colors hover:text-foreground',
          active ? 'text-foreground' : 'text-muted-foreground',
        )}
      >
        {label}
        <Icon
          className={cn('size-3 transition-opacity', !active && 'opacity-0 group-hover/sort:opacity-60 group-focus-visible/sort:opacity-60')}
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
  const hour24 = view.hour24 ?? localeUses24Hour()
  const columnCount = FIXED_COLUMNS + OPTIONAL_COLUMNS.filter(c => shows[c]).length
  const timeOfDay = (iso: string) => formatTimeOfDay(iso, hour24)
  const dayAndTime = (iso: string) => formatDayAndTime(iso, hour24)
  const [sortKey, setSortKey] = useState<SortKey>('start_time')
  const [sortDir, setSortDir] = useState<SortDir>('desc')
  const [page, setPage] = useState(1)
  const [filters, setFilters] = useState<Record<FilterFlag, boolean>>({ compacted: false, agents: false, mcp: false })
  const [search, setSearch] = useState('')
  const [focusedIdx, setFocusedIdx] = useState<number | null>(null)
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

  const totalPages = Math.ceil(sorted.length / PAGE_SIZE)
  const paginated = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)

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

  const groupByDay = sortKey === 'start_time'

  const dayTotals = useMemo(() => {
    const totals = new Map<string, DayTotal>()
    for (const s of sorted) {
      const m = metrics.get(s.session_id)!
      const day = localDay(s.start_time)
      const t = totals.get(day) ?? { sessions: 0, cost: 0, estimated: false }
      t.sessions += 1
      t.cost += m.shown.estimated_cost
      t.estimated ||= m.estimated
      totals.set(day, t)
    }
    return totals
  }, [sorted, metrics])
  const filteredOut = filtered.length !== sessions.length

  return (
    <div className="space-y-3">
      <TooltipProvider delayDuration={100}>
      <div className="overflow-hidden rounded-xl border border-border bg-card">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-3 py-2">
          <div className="relative w-64 max-w-full">
            <ListFilter className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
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
            <span aria-hidden className="mr-0.5 text-[12px] text-muted-foreground">Show only</span>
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
                  className={cn('h-7 rounded-full px-2.5 text-[12px] text-muted-foreground shadow-none aria-pressed:text-foreground', FILTER_PRESSED[f])}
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
            <PopoverContent align="end" className="w-48 p-2 text-[13px]">
              <fieldset className="flex flex-col">
                <legend className="px-2 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Columns</legend>
                {OPTIONAL_COLUMNS.map(column => (
                  <label key={column} className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 hover:bg-muted">
                    <input
                      type="checkbox"
                      className="size-3.5 accent-primary"
                      checked={shows[column]}
                      onChange={e => writeSessionTableView({ ...view, columns: { ...shows, [column]: e.target.checked } })}
                    />
                    {COLUMN_LABELS[column]}
                  </label>
                ))}
              </fieldset>
              <div className="my-1.5 border-t border-border" />
              <label className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 hover:bg-muted">
                <input
                  type="checkbox"
                  className="size-3.5 accent-primary"
                  checked={hour24}
                  onChange={e => writeSessionTableView({ ...view, hour24: e.target.checked })}
                />
                24-hour time
              </label>
            </PopoverContent>
          </Popover>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="bg-foreground/[0.06] dark:bg-background">
                <SortHeader label={groupByDay ? 'Time' : 'Started'} k="start_time" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="left" />
                <th scope="col" className="w-full min-w-56 px-3 py-2 text-left text-[12px] font-semibold text-muted-foreground">Session</th>
                {shows.active && <SortHeader label="Active" k="active_minutes" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />}
                {shows.messages && <SortHeader label="Messages" k="total_messages" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />}
                {shows.tool_calls && <SortHeader label="Tool calls" k="tool_calls" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />}
                {shows.tokens && <SortHeader label="Tokens" k="total_tokens" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />}
                {shows.cost && <SortHeader label="Cost" k="estimated_cost" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />}
                {shows.flags && <th scope="col" className="px-3 py-2 text-left text-[12px] font-semibold text-muted-foreground">Flags</th>}
              </tr>
            </thead>
            <tbody>
              {paginated.map((s, i) => {
                const m = metrics.get(s.session_id)!
                const projectName = projectDisplayName(s.project_path ?? '')
                const sessionTitle = s.ai_title || s.first_prompt
                const newDay = groupByDay && (i === 0 || localDay(paginated[i - 1].start_time) !== localDay(s.start_time))
                const earlier = continues.get(s.session_id)
                const dayTotal = newDay ? dayTotals.get(localDay(s.start_time)) : undefined

                return (
                  <Fragment key={s.session_id}>
                  {newDay && (
                    <tr className="bg-foreground/[0.03] dark:bg-foreground/[0.06]">
                      <th scope="colgroup" colSpan={columnCount} className="px-3 py-2 text-left text-[13px] font-semibold text-foreground">
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="flex items-center gap-2">
                            {relativeDay(s.start_time) && (
                              <span
                                className={cn(
                                  'rounded-full px-1.5 py-px text-[11px] font-semibold',
                                  relativeDay(s.start_time) === 'Today' ? 'bg-primary text-primary-foreground' : 'bg-foreground/10 text-foreground',
                                )}
                              >
                                {relativeDay(s.start_time)}
                              </span>
                            )}
                            {dayHeading(s.start_time)}
                          </span>
                          {dayTotal && (
                            <span className="flex items-baseline gap-3 text-[12px] font-normal text-muted-foreground [font-variant-numeric:tabular-nums]">
                              {dayTotal.sessions.toLocaleString()} {pluralize(dayTotal.sessions, 'session')}
                              <span className="text-[13px] font-semibold text-foreground">{dayTotal.estimated ? '~' : ''}{formatSpend(dayTotal.cost)}</span>
                            </span>
                          )}
                        </div>
                      </th>
                    </tr>
                  )}
                  <tr
                    ref={el => { rowRefs.current[i] = el }}
                    data-focused={i === focusedIdx || undefined}
                    onClick={e => {
                      if ((e.target as HTMLElement).closest('a, button')) return
                      router.push(`/sessions/${s.session_id}`)
                    }}
                    className={cn(
                      'group/row cursor-pointer hover:bg-muted transition-colors',
                      i === focusedIdx && 'ring-2 ring-primary ring-inset bg-muted',
                    )}
                  >
                    <td className="px-3 py-2 align-top text-muted-foreground [font-variant-numeric:tabular-nums] whitespace-nowrap">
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
                            <span className="ml-1.5 px-1 rounded-sm text-[10px] uppercase tracking-wider bg-muted text-muted-foreground cursor-help">partial</span>
                          </TooltipTrigger>
                          <TooltipContent side="right" className="text-xs">
                            Session extends outside the time window; metrics count only the turns inside it
                          </TooltipContent>
                        </Tooltip>
                      )}
                    </td>
                    <td className="relative px-3 py-2 align-top max-w-0">
                      <div className="flex items-start gap-2.5">
                        <div className="min-w-0 flex-auto">
                          <Link
                            href={`/sessions/${s.session_id}`}
                            className="text-foreground hover:text-primary transition-colors font-semibold truncate block"
                            title={s.project_path ?? ''}
                          >
                            {projectName}
                          </Link>
                          {sessionTitle && (
                            <p className="text-muted-foreground/85 truncate text-[12px]" title={sessionTitle}>
                              {sessionTitle}
                            </p>
                          )}
                          {earlier && (
                            <p className="text-[12px] text-muted-foreground">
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
                          className="pointer-events-none absolute top-1 right-2 border border-border bg-card opacity-0 shadow-xs hover:bg-card focus-visible:pointer-events-auto focus-visible:opacity-100 group-hover/row:pointer-events-auto group-hover/row:opacity-100 group-data-focused/row:pointer-events-auto group-data-focused/row:opacity-100"
                        />
                      </div>
                    </td>
                    {shows.active && (
                      <td className="px-3 py-2 align-top text-right text-muted-foreground [font-variant-numeric:tabular-nums] whitespace-nowrap">
                        <ActiveCell metrics={m} />
                      </td>
                    )}
                    {shows.messages && (
                      <td className="px-3 py-2 align-top text-right text-muted-foreground [font-variant-numeric:tabular-nums]">
                        <SlicedValue value={messages(m.shown).toLocaleString()} whole={m.whole && messages(m.whole).toLocaleString()} />
                      </td>
                    )}
                    {shows.tool_calls && (
                      <td className="px-3 py-2 align-top text-right text-muted-foreground [font-variant-numeric:tabular-nums]">
                        <SlicedValue value={m.shown.orchestrator_tool_calls.toLocaleString()} whole={m.whole && m.whole.orchestrator_tool_calls.toLocaleString()} />
                      </td>
                    )}
                    {shows.tokens && (
                      <td className="px-3 py-2 align-top text-right text-muted-foreground [font-variant-numeric:tabular-nums]">
                        <TokensCell metrics={m} />
                      </td>
                    )}
                    {shows.cost && (
                      <td className="px-3 py-2 align-top text-right font-medium text-foreground [font-variant-numeric:tabular-nums] whitespace-nowrap">
                        <SessionCostCell metrics={m} />
                      </td>
                    )}
                    {shows.flags && (
                      <td className="px-3 py-2 align-top">
                        <SessionBadges
                          compact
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
            Page {page} of {totalPages} · {sorted.length} {pluralize(sorted.length, 'session')}
          </span>
          <div className="flex gap-1">
            <button
              onClick={() => { setPage(p => Math.max(1, p - 1)); setFocusedIdx(null) }}
              disabled={page === 1}
              className="px-2 py-1 rounded-sm border border-border text-muted-foreground hover:text-foreground hover:border-primary/40 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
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
              className="px-2 py-1 rounded-sm border border-border text-muted-foreground hover:text-foreground hover:border-primary/40 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              →
            </button>
          </div>
        </div>
      )}
    </div>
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
  const shown = `${m.estimated ? '~' : ''}${formatSpend(total)}`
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
