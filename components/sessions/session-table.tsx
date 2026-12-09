'use client'

import { Fragment, useState, useMemo, useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from 'lucide-react'
import { SESSION_FLAGS, SessionBadges, type SessionFlag } from './session-badges'
import { Input } from '@/components/ui/input'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { formatCost, formatDuration, formatSpend, formatTokens, projectDisplayName, pluralize } from '@/lib/decode'
import { metricTokens, sessionMetrics } from '@/lib/session-ledger'
import { findContinuations } from '@/lib/session-continuations'
import { ACTIVE_GAP_LIMIT_MS } from '@/lib/active-time'
import { cn } from '@/lib/utils'
import type { SessionMetrics, SessionWithFacet, SessionsWindowSummary } from '@/types/claude'

const PAGE_SIZE = 25

type SortKey = 'start_time' | 'active_minutes' | 'total_messages' | 'estimated_cost' | 'tool_calls' | 'total_tokens'
type SortDir = 'asc' | 'desc'

interface Props {
  sessions: SessionWithFacet[]
  windowSummary?: SessionsWindowSummary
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

const dayHeading = (iso: string) => new Date(iso).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
const timeOfDay = (iso: string) => new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
const dayAndTime = (iso: string) => new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const localDay = (iso: string) => new Date(iso).toDateString()

type FilterFlag = Extract<SessionFlag, 'compacted' | 'agents' | 'mcp'>
const FILTERS: FilterFlag[] = ['compacted', 'agents', 'mcp']
const HAS_FLAG: Record<FilterFlag, (s: SessionWithFacet) => boolean | undefined> = {
  compacted: s => s.has_compaction,
  agents: s => s.uses_task_agent,
  mcp: s => s.uses_mcp,
}

function SortHeader({
  label, k, sortKey, sortDir, onSort, align = 'right',
}: {
  label: string
  k: SortKey
  sortKey: SortKey
  sortDir: SortDir
  onSort: (k: SortKey) => void
  align?: 'left' | 'right'
}) {
  const active = sortKey === k
  const Icon = !active ? ArrowUpDown : sortDir === 'desc' ? ArrowDown : ArrowUp
  return (
    <th
      scope="col"
      aria-sort={active ? (sortDir === 'desc' ? 'descending' : 'ascending') : 'none'}
      className={cn('px-3 py-2', align === 'right' ? 'text-right' : 'text-left')}
    >
      <button
        type="button"
        onClick={() => onSort(k)}
        className={cn(
          'inline-flex items-center gap-1 text-[12px] font-semibold whitespace-nowrap transition-colors hover:text-foreground',
          active ? 'text-foreground' : 'text-muted-foreground',
        )}
      >
        {label}
        <Icon className={cn('size-3', !active && 'opacity-60')} aria-hidden />
      </button>
    </th>
  )
}

export function SessionTable({ sessions, windowSummary }: Props) {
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
  const filteredOut = filtered.length !== sessions.length

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-x-4 gap-y-2 items-center">
        <div className="relative w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            aria-label="Search sessions by project or prompt"
            placeholder="Search project or prompt…"
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1); setFocusedIdx(null) }}
            className="h-8 pl-8 text-[13px]"
          />
        </div>
        <fieldset className="flex flex-wrap items-center gap-3">
          <legend className="sr-only">Only sessions that</legend>
          {FILTERS.map(f => {
            const { icon: Icon, label } = SESSION_FLAGS[f]
            return (
              <label key={f} className="flex items-center gap-1.5 text-[13px] text-muted-foreground cursor-pointer hover:text-foreground transition-colors">
                <input
                  type="checkbox"
                  checked={filters[f]}
                  onChange={e => { setFilters(prev => ({ ...prev, [f]: e.target.checked })); setPage(1); setFocusedIdx(null) }}
                  className="accent-primary"
                />
                <Icon className="size-3.5" aria-hidden />
                {label}
              </label>
            )
          })}
        </fieldset>
        <span className="ml-auto text-[13px] text-muted-foreground" aria-live="polite">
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
      </div>

      <TooltipProvider delayDuration={100}>
      <div className="border border-border rounded overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="border-b border-border bg-muted">
                <SortHeader label={groupByDay ? 'Time' : 'Started'} k="start_time" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} align="left" />
                <th scope="col" className="w-full px-3 py-2 text-left text-[12px] font-semibold text-muted-foreground">Session</th>
                <SortHeader label="Active" k="active_minutes" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
                <SortHeader label="Messages" k="total_messages" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
                <SortHeader label="Tool calls" k="tool_calls" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
                <SortHeader label="Tokens" k="total_tokens" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
                <SortHeader label="Cost" k="estimated_cost" sortKey={sortKey} sortDir={sortDir} onSort={toggleSort} />
                <th scope="col" className="px-3 py-2 text-left text-[12px] font-semibold text-muted-foreground">Flags</th>
              </tr>
            </thead>
            <tbody>
              {paginated.map((s, i) => {
                const m = metrics.get(s.session_id)!
                const projectName = projectDisplayName(s.project_path ?? '')
                const sessionTitle = s.ai_title || s.first_prompt
                const newDay = groupByDay && (i === 0 || localDay(paginated[i - 1].start_time) !== localDay(s.start_time))
                const earlier = continues.get(s.session_id)

                return (
                  <Fragment key={s.session_id}>
                  {newDay && (
                    <tr className="border-b border-border bg-background">
                      <th scope="colgroup" colSpan={8} className="px-3 pt-4 pb-1.5 text-left text-[12px] font-semibold text-foreground">
                        {dayHeading(s.start_time)}
                      </th>
                    </tr>
                  )}
                  <tr
                    ref={el => { rowRefs.current[i] = el }}
                    className={[
                      'border-b border-border/50 hover:bg-muted transition-colors',
                      i === focusedIdx ? 'ring-2 ring-primary ring-inset bg-muted' : '',
                    ].join(' ')}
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
                            <span className="ml-1.5 px-1 rounded text-[10px] uppercase tracking-wider bg-muted text-muted-foreground cursor-help">partial</span>
                          </TooltipTrigger>
                          <TooltipContent side="right" className="text-xs">
                            Session extends outside the time window; metrics count only the turns inside it
                          </TooltipContent>
                        </Tooltip>
                      )}
                    </td>
                    <td className="px-3 py-2 align-top max-w-0">
                      <Link
                        href={`/sessions/${s.session_id}`}
                        className="text-foreground hover:text-primary transition-colors font-medium truncate block"
                        title={s.project_path ?? ''}
                      >
                        {projectName}
                      </Link>
                      {sessionTitle && (
                        <p className="text-muted-foreground truncate text-[12px]" title={sessionTitle}>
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
                    </td>
                    <td className="px-3 py-2 align-top text-right text-muted-foreground [font-variant-numeric:tabular-nums] whitespace-nowrap">
                      <ActiveCell metrics={m} />
                    </td>
                    <td className="px-3 py-2 align-top text-right text-muted-foreground [font-variant-numeric:tabular-nums]">
                      <SlicedValue value={messages(m.shown).toLocaleString()} whole={m.whole && messages(m.whole).toLocaleString()} />
                    </td>
                    <td className="px-3 py-2 align-top text-right text-muted-foreground [font-variant-numeric:tabular-nums]">
                      <SlicedValue value={m.shown.orchestrator_tool_calls.toLocaleString()} whole={m.whole && m.whole.orchestrator_tool_calls.toLocaleString()} />
                    </td>
                    <td className="px-3 py-2 align-top text-right text-muted-foreground [font-variant-numeric:tabular-nums]">
                      <TokensCell metrics={m} />
                    </td>
                    <td className="px-3 py-2 align-top text-right text-foreground [font-variant-numeric:tabular-nums] whitespace-nowrap">
                      <SessionCostCell metrics={m} />
                    </td>
                    <td className="px-3 py-2 align-top">
                      <SessionBadges
                        has_compaction={s.has_compaction}
                        uses_task_agent={s.uses_task_agent}
                        uses_mcp={s.uses_mcp}
                        uses_web_search={s.uses_web_search}
                        uses_web_fetch={s.uses_web_fetch}
                        has_thinking={s.has_thinking}
                        thinking="when-missing"
                      />
                    </td>
                  </tr>
                  </Fragment>
                )
              })}
              {paginated.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-3 py-8 text-center text-muted-foreground text-[13px]">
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
              className="px-2 py-1 rounded border border-border text-muted-foreground hover:text-foreground hover:border-primary/40 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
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
                  className={`px-2 py-1 rounded border transition-colors ${p === page ? 'border-primary text-primary' : 'border-border text-muted-foreground hover:text-foreground hover:border-primary/40'}`}
                >
                  {p}
                </button>
              ))
            })()}
            <button
              onClick={() => { setPage(p => Math.min(totalPages, p + 1)); setFocusedIdx(null) }}
              disabled={page === totalPages}
              className="px-2 py-1 rounded border border-border text-muted-foreground hover:text-foreground hover:border-primary/40 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              →
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

const HINT = 'cursor-help underline decoration-dotted decoration-primary/40 underline-offset-2'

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
