'use client'

import { Suspense, use, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'

import useSWR from 'swr'
import { apiFetch } from '@/lib/base-path'
import { TopBar } from '@/components/layout/top-bar'
import { SessionSidebar } from '@/components/sessions/replay/session-sidebar'
import { TurnList } from '@/components/sessions/replay/turn-list'
import { SessionBadges } from '@/components/sessions/session-badges'
import { ShareSessionButton } from '@/components/sessions/share-session-button'
import { formatCost, formatTokens, formatDuration, projectDisplayName } from '@/lib/decode'
import { modelLabel } from '@/lib/model-label'
import { groupByRun, sortWorkflowAgents } from '@/lib/workflow-agents'
import type { AgentRun, AgentTimeline, ReplayData, SessionWithFacet, WorkflowRun } from '@/types/claude'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { RawApiTab } from '@/components/sessions/raw-api/raw-api-tab'
import { AgentTimelineTab } from '@/components/sessions/agents/agent-timeline-tab'
import { AgentDetailsSheet } from '@/components/sessions/agents/agent-details-sheet'
import { OrchestratorSheet } from '@/components/sessions/agents/orchestrator-sheet'
import { WorkflowDetailsSheet } from '@/components/sessions/agents/workflow-details-sheet'
import { ContextTab } from '@/components/sessions/context/context-tab'
import { TimeWindowBar } from '@/components/sessions/time-window-bar'
import { intersectsWindow, windowFromSearch, windowToSearch, type TimeWindow } from '@/lib/time-window'
import { turnAtTime, flashTurn, turnSelector } from '@/lib/turn-at-time'
import { waitForElement } from '@/lib/wait-for-element'
import { windowReplay } from '@/lib/windowed-replay'
import { ReplaySearch } from '@/components/sessions/replay/replay-search'
import { useReplaySearch } from '@/components/sessions/replay/use-replay-search'
import { REPLAY_HIGHLIGHTS } from '@/lib/replay-highlight'
import { DiagnosisPanel } from '@/components/sessions/diagnosis-panel'
import { diagnoseSession, type FindingLink } from '@/lib/session-diagnosis'
import { AlertTriangle, MessageSquare, Coins, DollarSign, Clock, Zap, Radio, Bot, Loader2, Gauge } from 'lucide-react'

const fetcher = (url: string) =>
  apiFetch(url).then(r => { if (!r.ok) throw new Error(`API error ${r.status}`); return r.json() })

type ReplayResponse = ReplayData

type Drawer =
  | { kind: 'agent'; agent: AgentRun; scrollToMs?: number }
  | { kind: 'workflow'; run: WorkflowRun }
  | null

const JUMP_TARGET_MOUNT_TIMEOUT_MS = 2000

function SessionDetailPageInner({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)

  const { data: sessionReplay, error: replayError, isLoading: replayLoading } =
    useSWR<ReplayResponse>(`/api/sessions/${id}/replay`, fetcher)

  const { data: metaData } =
    useSWR<{ session: SessionWithFacet }>(`/api/sessions/${id}`, fetcher)

  const meta = metaData?.session

  const { data: timeline } = useSWR<AgentTimeline>(`/api/sessions/${id}/agents`, fetcher, {
    refreshInterval: latest => (latest?.agents.some(a => a.outcome === 'running') || latest?.workflows?.some(w => w.status === 'running') ? 10_000 : 0),
  })
  const searchParams = useSearchParams()
  const [win, setWin] = useState(() => windowFromSearch(searchParams.toString()))
  const onWindowChange = useCallback((w: TimeWindow | null) => {
    setWin(w)
    const url = `${window.location.pathname}${windowToSearch(window.location.search, w)}${window.location.hash}`
    window.history.replaceState(null, '', url)
  }, [])

  const topLevelAgentsAndWorkflowsInWindow = timeline
    ? timeline.agents.filter(a => !a.parent_id && !a.workflow && intersectsWindow(a.start, a.end, win)).length
      + (timeline.workflows ?? []).filter(w => intersectsWindow(w.start, w.end, win)).length
    : 0

  const windowedReplay = useMemo<ReplayData | null>(() => {
    if (!sessionReplay) return null
    return win ? windowReplay(sessionReplay, win) : sessionReplay
  }, [sessionReplay, win])

  const sessionCostWithAgents = meta?.estimated_cost ?? sessionReplay?.total_cost ?? 0
  const agentsCost = meta?.agents_cost ?? 0
  const costSource = meta?.reported_cost ? 'Reported by Claude Code' : 'Estimated from the rate table'
  const sessionAgentCount = meta?.agent_count ?? 0
  const shownCost = win ? (windowedReplay?.total_cost ?? 0) : sessionCostWithAgents
  const fallbackPriced = useMemo(() => {
    const all = meta?.unpriced_models ?? []
    if (!win || !windowedReplay) return all
    const inView = new Set(windowedReplay.turns.map(t => t.model))
    return all.filter(u => inView.has(u.model))
  }, [meta, win, windowedReplay])

  const [tab, setTab] = useState('replay')
  const [agentsExpanded, setAgentsExpanded] = useState<Set<string>>()

  const [drawer, setDrawer] = useState<Drawer>(null)
  const [orchestratorAt, setOrchestratorAt] = useState<number | null>(null)
  const onSelectAgent = useCallback((agent: AgentRun, scrollToMs?: number) => setDrawer({ kind: 'agent', agent, scrollToMs }), [])
  const onSelectWorkflow = useCallback((run: WorkflowRun) => setDrawer({ kind: 'workflow', run }), [])
  const closeDrawer = useCallback((kind: NonNullable<Drawer>['kind']) => setDrawer(d => (d?.kind === kind ? null : d)), [])
  const drawerAgent = drawer?.kind === 'agent' ? drawer.agent : null
  const drawerRun = drawer?.kind === 'workflow' ? drawer.run : null
  const onOpenOrchestratorAt = useCallback((atMs: number) => setOrchestratorAt(atMs), [])
  const drawerOpen = drawer !== null || orchestratorAt !== null
  const agentsById = useMemo(() => new Map((timeline?.agents ?? []).map(a => [a.id, a])), [timeline])
  const runById = useMemo(() => new Map((timeline?.workflows ?? []).map(w => [w.id, w])), [timeline])
  const runAgents = useMemo(() => {
    const grouped = groupByRun(timeline?.agents ?? [])
    return new Map([...grouped].map(([id, list]) => [id, sortWorkflowAgents(list)]))
  }, [timeline])
  const [jump, setJump] = useState<{ index: number; nonce: number } | null>(null)

  const toolResults = useMemo(() => {
    const map = new Map<string, { content: string; is_error: boolean }>()
    for (const t of sessionReplay?.turns ?? []) {
      for (const r of t.tool_results ?? []) map.set(r.tool_use_id, { content: r.content, is_error: r.is_error })
    }
    return map
  }, [sessionReplay])
  const [listRoot, setListRoot] = useState<HTMLDivElement | null>(null)
  const search = useReplaySearch(sessionReplay?.turns, {
    names: REPLAY_HIGHLIGHTS,
    root: listRoot,
    enabled: tab === 'replay',
  })

  const jumpRef = useRef<string | null>(null)
  useEffect(() => {
    if (tab !== 'replay' || !listRoot || !jumpRef.current) return
    const uuid = jumpRef.current
    jumpRef.current = null
    let undo: (() => void) | undefined
    const stopWaiting = waitForElement(listRoot, turnSelector(uuid), JUMP_TARGET_MOUNT_TIMEOUT_MS, el => { undo = flashTurn(el) })
    return () => { stopWaiting(); undo?.() }
    // `jump` too: a finding asks for a turn while the Replay is already open
  }, [tab, listRoot, jump])
  const jumpToTurn = (uuid: string) => {
    jumpRef.current = uuid
    const idx = sessionReplay?.turns.findIndex(t => t.uuid === uuid) ?? -1
    if (idx >= 0) setJump(j => ({ index: idx, nonce: (j?.nonce ?? 0) + 1 }))
    setTab('replay')
  }
  // ─── What explains this session, read from the same data the tabs show
  const findings = useMemo(
    () => (sessionReplay
      ? diagnoseSession({ turns: sessionReplay.turns, compactions: sessionReplay.compactions, agents: timeline?.agents, workflows: timeline?.workflows, window: win })
      : []),
    [sessionReplay, timeline, win],
  )
  const openFinding = (link: FindingLink) => {
    const agent = link.agent_id ? agentsById.get(link.agent_id) : undefined
    const run = link.workflow_id ? runById.get(link.workflow_id) : undefined
    if (link.turn_uuid) jumpToTurn(link.turn_uuid)
    else if (agent) onSelectAgent(agent)
    else if (run) onSelectWorkflow(run)
  }
  const jumpToTime = (timeMs: number) => {
    const t = sessionReplay ? turnAtTime(sessionReplay.turns, timeMs) : undefined
    if (t) jumpToTurn(t.uuid)
  }

  if (replayError) {
    return (
      <div className="flex flex-col min-h-screen">
        <TopBar title="Session Replay" subtitle="Error" />
        <div className="p-6">
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>Error loading session: {String(replayError)}</AlertDescription>
          </Alert>
        </div>
      </div>
    )
  }

  if (replayLoading || !sessionReplay || !windowedReplay) {
    return (
      <div className="flex flex-col min-h-screen">
        <TopBar title="Session Replay" subtitle="Loading…" />
        <div className="p-6 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-xl" />)}
          </div>
          <div className="space-y-4">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className={`h-${i % 2 === 0 ? '16' : '28'} rounded-xl`} />
            ))}
          </div>
        </div>
      </div>
    )
  }

  const projectName = meta ? projectDisplayName(meta.project_path ?? '') : id.slice(0, 8)

  let orchestratorTokensInWindow = 0
  for (const t of windowedReplay.turns) {
    if (t.usage) {
      orchestratorTokensInWindow +=
        (t.usage.input_tokens ?? 0)
        + (t.usage.output_tokens ?? 0)
        + (t.usage.cache_creation_input_tokens ?? 0)
        + (t.usage.cache_read_input_tokens ?? 0)
    }
  }
  const sessionTokensWithAgents = meta
    ? meta.input_tokens + meta.output_tokens + (meta.cache_creation_input_tokens ?? 0) + (meta.cache_read_input_tokens ?? 0)
    : null
  const shownTokens = !win && sessionTokensWithAgents !== null ? sessionTokensWithAgents : orchestratorTokensInWindow
  const discardedTurns = windowedReplay.turns.filter(t => t.type === 'assistant' && t.discarded).length
  const durationMinutes = win ? (win.to - win.from) / 60_000 : (meta?.duration_minutes ?? 0)

  return (
    <div className="flex flex-col min-h-screen">
      <TopBar
        title={sessionReplay.ai_title ?? `${projectName} · ${sessionReplay.slug ?? id.slice(0, 8)}`}
        subtitle={`${projectName} · ${sessionReplay.git_branch ?? '?'} · v${sessionReplay.version ?? '?'} · ${formatCost(sessionCostWithAgents)}`}
      />

      <div className="border-b border-border bg-muted/30 px-4 py-4 md:px-6">
        <div className="mb-4">
          <TimeWindowBar
            window={win}
            onChange={onWindowChange}
            timeline={timeline}
            sessionStart={timeline ? new Date(timeline.start).getTime() : undefined}
            sessionEnd={timeline ? new Date(timeline.end).getTime() : undefined}
          />
        </div>
        <div
          className={
            3 + (meta || win ? 1 : 0) + (windowedReplay.compactions.length > 0 ? 1 : 0) >= 5
              ? 'grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5'
              : 'grid grid-cols-2 gap-4 sm:grid-cols-4'
          }
        >
          <Card className="gap-0">
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4" /> Turns
              </CardDescription>
              <CardTitle className="text-3xl font-bold tabular-nums">
                {windowedReplay.turns.filter(t => t.type === 'assistant').length}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground">
                Assistant messages{discardedTurns > 0 ? ` · ${discardedTurns} discarded by rewind` : ''}
              </p>
            </CardContent>
          </Card>

          <Card className="gap-0">
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center gap-2">
                <Coins className="h-4 w-4" /> Tokens
              </CardDescription>
              <CardTitle className="text-3xl font-bold tabular-nums text-blue-700 dark:text-[#60a5fa]">{formatTokens(shownTokens)}</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground">
                {!win && sessionAgentCount > 0 ? 'Input + output + cache, incl. agents' : 'Input + output + cache'}
              </p>
            </CardContent>
          </Card>

          <Card className="gap-0">
            <CardHeader className="pb-2">
              <CardDescription className="flex items-center gap-2">
                <DollarSign className="h-4 w-4" /> Cost
              </CardDescription>
              <CardTitle className="text-3xl font-bold tabular-nums text-[#d97706]">
                {formatCost(shownCost)}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-xs text-muted-foreground">
                {win
                  ? 'Estimated orchestrator spend in window'
                  : sessionAgentCount > 0
                    ? `orchestrator ${formatCost(sessionCostWithAgents - agentsCost)} · agents ${formatCost(agentsCost)} (${sessionAgentCount})`
                    : costSource}
              </p>
              {!win && sessionAgentCount > 0 && <p className="mt-0.5 text-xs text-muted-foreground">{costSource}</p>}
              {fallbackPriced.length > 0 && (
                <p
                  className="mt-1.5 flex items-start gap-1 text-xs text-amber-600 dark:text-amber-400"
                  title={`${fallbackPriced.map(u => `${u.model} is charged at ${u.priced_as} rates`).join('\n')}\nAdd an entry keyed on the model id to ~/.cc-lens/pricing.json to price it exactly.`}
                >
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-px" />
                  <span>
                    No price for {fallbackPriced.map(u => modelLabel(u.model) ?? u.model).join(', ')}: charged at{' '}
                    {[...new Set(fallbackPriced.map(u => u.priced_as))].join(', ')} rates
                  </span>
                </p>
              )}
            </CardContent>
          </Card>

          {(meta || win) && (
            <Card className="gap-0">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-2">
                  <Clock className="h-4 w-4" /> Duration
                </CardDescription>
                <CardTitle className="text-3xl font-bold tabular-nums">
                  {formatDuration(durationMinutes)}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground">{win ? 'Selected window' : 'Session span'}</p>
              </CardContent>
            </Card>
          )}

          {windowedReplay.compactions.length > 0 && (
            <Card className="gap-0 border-amber-500/25">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center gap-2">
                  <Zap className="h-4 w-4 text-amber-500" /> Compactions
                </CardDescription>
                <CardTitle className="text-3xl font-bold tabular-nums text-amber-500">
                  {windowedReplay.compactions.length}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-muted-foreground">Context events</p>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          {meta && (
            <SessionBadges
              has_compaction={windowedReplay.compactions.length > 0}
              uses_task_agent={meta.uses_task_agent}
              uses_mcp={meta.uses_mcp}
              uses_web_search={meta.uses_web_search}
              uses_web_fetch={meta.uses_web_fetch}
              has_thinking={meta.has_thinking}
            />
          )}
          <div className="ml-auto">
            <ShareSessionButton sessionId={id} />
          </div>
        </div>

        <DiagnosisPanel findings={findings} complete={!!timeline} onOpen={openFinding} />
      </div>

      <Tabs value={tab} onValueChange={setTab} className="flex flex-1 flex-col overflow-hidden">
        <div className="border-b border-border px-4 pt-2">
          <TabsList variant="line">
            <TabsTrigger value="replay" className="gap-2">
              <MessageSquare className="h-4 w-4" />
              Replay
            </TabsTrigger>
            <TabsTrigger value="agents" className="gap-2">
              <Bot className="h-4 w-4" />
              Agents
              {!timeline && <Loader2 className="h-3 w-3 animate-spin text-muted-foreground" aria-label="Loading agents" />}
              {timeline && topLevelAgentsAndWorkflowsInWindow > 0 && (
                <span className="rounded-full bg-muted px-1.5 text-[10px] tabular-nums text-muted-foreground">{topLevelAgentsAndWorkflowsInWindow}</span>
              )}
            </TabsTrigger>
            <TabsTrigger value="context" className="gap-2">
              <Gauge className="h-4 w-4" />
              Context
            </TabsTrigger>
            <TabsTrigger value="raw" className="gap-2">
              <Radio className="h-4 w-4" />
              Raw API
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="replay" className="flex flex-1 flex-col overflow-hidden data-[state=inactive]:hidden">
          <div className="flex flex-1 overflow-hidden">
            <div className="flex-1 min-w-0 overflow-y-auto px-4 py-6 max-w-6xl">
              {win && windowedReplay.turns.length === 0 && (
                <p className="py-3 text-center text-sm text-muted-foreground">No turns in the selected window. The whole session is shown dimmed.</p>
              )}
              <ReplaySearch
                open={search.open}
                onOpenChange={search.onOpenChange}
                query={search.query}
                onQueryChange={search.onQueryChange}
                caseSensitive={search.caseSensitive}
                onCaseSensitiveChange={search.onCaseSensitiveChange}
                exact={search.exact}
                onExactChange={search.onExactChange}
                hits={search.hits}
                current={search.position}
                onStep={search.onStep}
                ownsFindShortcut={!drawerOpen}
              />
              <div ref={setListRoot}>
                <TurnList
                  turns={sessionReplay.turns}
                  toolResults={toolResults}
                  compactions={sessionReplay.compactions}
                  window={win}
                  hitUuids={search.hitUuids}
                  current={search.current}
                  focus={jump ?? (search.current ? { index: search.current.index, nonce: search.current.index } : null)}
                  onRenderedChange={search.onRenderedChange}
                />
              </div>
            </div>

            <div className="w-64 shrink-0 overflow-y-auto border-l border-border px-4 py-6">
              <SessionSidebar replay={windowedReplay} meta={meta} />
            </div>
          </div>
        </TabsContent>

        <TabsContent value="agents" className="flex-1 overflow-y-auto data-[state=inactive]:hidden">
          {tab === 'agents' && !timeline && (
            <div className="space-y-4 px-4 py-5 md:px-6">
              <Skeleton className="h-5 w-72 rounded" />
              <Skeleton className="h-4 w-full max-w-3xl rounded" />
              <Skeleton className="h-64 rounded-xl" />
            </div>
          )}
          {tab === 'agents' && timeline && (
            <AgentTimelineTab sessionId={id} timeline={timeline} window={win} expanded={agentsExpanded} onExpandedChange={setAgentsExpanded} onWindowChange={onWindowChange} onSelectAgent={onSelectAgent} onSelectWorkflow={onSelectWorkflow} onOpenOrchestratorAt={onOpenOrchestratorAt} />
          )}
        </TabsContent>

        <TabsContent value="context" className="flex-1 overflow-y-auto data-[state=inactive]:hidden">
          {tab === 'context' && (
            <ContextTab
              sessionId={id}
              replay={sessionReplay}
              timeline={timeline}
              window={win}
              onWindowChange={onWindowChange}
              onOpenOrchestratorAt={onOpenOrchestratorAt}
              onOpenAgentAt={onSelectAgent}
              onJumpToTime={jumpToTime}
              onJumpToTurn={jumpToTurn}
            />
          )}
        </TabsContent>

        <TabsContent value="raw" className="flex-1 overflow-y-auto data-[state=inactive]:hidden">
          <RawApiTab sessionId={id} />
        </TabsContent>
      </Tabs>

      {timeline && (
        <OrchestratorSheet
          sessionId={id}
          timeline={timeline}
          atMs={orchestratorAt}
          onClose={() => setOrchestratorAt(null)}
          onJumpToTime={ms => { setOrchestratorAt(null); jumpToTime(ms) }}
        />
      )}

      <AgentDetailsSheet
        sessionId={id}
        agent={drawerAgent}
        scrollToMs={drawer?.kind === 'agent' ? drawer.scrollToMs : undefined}
        parent={drawerAgent?.parent_id ? agentsById.get(drawerAgent.parent_id) : undefined}
        workflow={drawerAgent?.workflow ? runById.get(drawerAgent.workflow.id) : undefined}
        onClose={() => closeDrawer('agent')}
        onJumpToTurn={uuid => { closeDrawer('agent'); jumpToTurn(uuid) }}
        onOpenWorkflow={onSelectWorkflow}
      />

      <WorkflowDetailsSheet
        sessionId={id}
        run={drawerRun}
        agents={drawerRun ? runAgents.get(drawerRun.id) ?? [] : []}
        onClose={() => closeDrawer('workflow')}
        onOpenAgent={a => onSelectAgent(a)}
        onJumpToTurn={uuid => { closeDrawer('workflow'); jumpToTurn(uuid) }}
      />
    </div>
  )
}

export default function SessionDetailPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense fallback={null}>
      <SessionDetailPageInner params={params} />
    </Suspense>
  )
}
