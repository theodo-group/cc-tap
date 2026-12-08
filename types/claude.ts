// ─── Stats Cache ─────────────────────────────────────────────────────────────

export interface DailyActivity {
  date: string
  messageCount: number
  sessionCount: number
  toolCallCount: number
}

export interface DailyTokens {
  date: string
  tokensByModel: Record<string, number>
}

export interface ModelUsage {
  inputTokens: number
  outputTokens: number
  cacheReadInputTokens: number
  cacheCreationInputTokens: number
  /** The part of cacheCreationInputTokens written to the 1-hour cache (2× input, vs 1.25× for
   *  the 5-minute one). Absent in Claude Code's own files and in older records: all 5-minute. */
  cacheCreation1hInputTokens?: number
  /** The model's cost: Claude Code's figure when the session reported one, else the
   *  pricing table's. 0 means not priced yet (Claude Code's own files may carry it). */
  costUSD: number
  webSearchRequests: number
}

/** A session's cost as Claude Code wrote it in its last cost-state line */
export interface ReportedCost {
  total: number
  /** per model id, as the transcript's assistant lines name it */
  by_model: Record<string, number>
}

export interface LongestSession {
  sessionId: string
  duration: number
  messageCount: number
  timestamp: string
}

export interface StatsCache {
  version: number
  lastComputedDate: string
  dailyActivity: DailyActivity[]
  tokensByDate: DailyTokens[]
  dailyModelTokens?: DailyTokens[]
  modelUsage: Record<string, ModelUsage>
  totalSessions: number
  totalMessages: number
  longestSession: LongestSession
  firstSessionDate: string
  hourCounts: Record<string, number>
  totalSpeculationTimeSavedMs: number
}

// ─── Session Meta ─────────────────────────────────────────────────────────────

export interface SessionMeta {
  session_id: string
  project_path: string
  start_time: string
  last_activity?: string
  duration_minutes: number
  user_message_count: number
  assistant_message_count: number
  tool_counts: Record<string, number>
  /** Skill (slash-command) invocations by skill name, e.g. { browse: 3 } */
  skill_counts?: Record<string, number>
  languages: Record<string, number>
  git_commits: number
  git_pushes: number
  input_tokens: number
  output_tokens: number
  cache_creation_input_tokens?: number
  cache_read_input_tokens?: number
  first_prompt: string
  user_interruptions: number
  user_response_times: number[]
  tool_errors: number
  tool_error_categories: Record<string, number>
  uses_task_agent: boolean
  uses_mcp: boolean
  uses_web_search: boolean
  uses_web_fetch: boolean
  lines_added: number
  lines_removed: number
  files_modified: number
  message_hours: number[]
  user_message_timestamps: string[]
  /** Per-model usage across the orchestrator and every sub-agent transcript */
  model_usage?: Record<string, ModelUsage>
  /** Per-model usage of the sub-agent / workflow transcripts alone, a subset of model_usage */
  agent_model_usage?: Record<string, ModelUsage>
  /** The cost Claude Code reported in the transcript, when it covers the whole session
   *  (lib/reported-cost.ts); null or absent means the cost is the pricing table's estimate */
  reported_cost?: ReportedCost | null
  /** Sub-agent transcripts (Agent, Task, Workflow runs) that were read for this session */
  agent_count?: number
}

// ─── Facets ──────────────────────────────────────────────────────────────────

export interface Facet {
  session_id: string
  underlying_goal: string
  goal_categories: Record<string, number>
  outcome: string
  user_satisfaction_counts: Record<string, number>
  claude_helpfulness: string
  session_type: string
  friction_counts: Record<string, number>
  friction_detail: string
  primary_success: string
  brief_summary: string
}

// ─── Session with Facet joined ───────────────────────────────────────────────

/** The numbers a session is measured by, whole or restricted to a time window.
 *  Whole-session values come from `sessionMetrics()`, windowed ones from
 *  `sliceSession()`; both live in lib/session-ledger.ts. */
export interface SessionMetrics {
  input_tokens: number
  output_tokens: number
  cache_read_input_tokens: number
  cache_creation_input_tokens: number
  user_message_count: number
  /** orchestrator turns only, like SessionMeta.assistant_message_count */
  assistant_message_count: number
  /** orchestrator tool_use blocks only, like SessionMeta.tool_counts */
  tool_calls: number
  duration_minutes: number
  /** tokens (all four kinds) spent by sub-agent turns */
  agents_tokens: number
  agents_cost: number
  model_usage: Record<string, ModelUsage>
  estimated_cost: number
}

/** A session's metrics restricted to the turns inside a time window */
export interface SessionSlice extends SessionMetrics {
  /** ms, inclusive */
  from: number
  to: number
  /** the session starts before `from` or keeps going after `to` */
  partial: boolean
}

/** A model the pricing table has no entry for, and the entry whose rates it was charged at */
export interface UnpricedModel {
  model: string
  priced_as: string
}

export interface SessionPrices {
  estimated_cost: number
  /** The part of estimated_cost spent inside sub-agent transcripts */
  agents_cost: number
  cache_savings: number
}

export interface SessionWithFacet extends SessionMeta, SessionPrices {
  facet?: Facet
  /** Models in model_usage priced at another entry's rates, so estimated_cost is an estimate */
  unpriced_models?: UnpricedModel[]
  slug?: string
  ai_title?: string
  version?: string
  git_branch?: string
  has_compaction?: boolean
  has_thinking?: boolean
  /** Present when the list was requested with ?from&to */
  slice?: SessionSlice
}

/** GET /api/sessions?from&to */
export interface SessionsRangeSummary {
  from: number
  to: number
  sessions: number
  tokens: number
  cost: number
}

export interface SessionsResponse {
  sessions: SessionWithFacet[]
  total: number
  range?: SessionsRangeSummary
}

/** GET /api/usage-windows: one 5h usage window in which a request was
 *  rejected for hitting the subscription limit. `start` is inferred as
 *  reset − 5h; the quota is shared with claude.ai and other devices. */
export interface UsageWindow {
  /** ms */
  reset: number
  start: number
  first_hit_at: number
  sessions: number
}

// ─── Live Sessions (~/.claude/sessions) ──────────────────────────────────────

export interface LiveSession {
  pid: number
  sessionId: string
  cwd: string
  startedAt: number
  version?: string
  kind?: string
  entrypoint?: string
  status?: string
  updatedAt?: number
}

// ─── Replay / JSONL ──────────────────────────────────────────────────────────

export interface TurnUsage {
  input_tokens: number
  output_tokens: number
  cache_creation_input_tokens: number
  cache_read_input_tokens: number
  cache_creation?: {
    ephemeral_5m_input_tokens: number
    ephemeral_1h_input_tokens: number
  }
  service_tier?: string
  inference_geo?: string
  speed?: string
}

export interface ToolCall {
  id: string
  name: string
  input: Record<string, unknown>
  result?: string
  is_error?: boolean
}

export interface ReplayTurn {
  uuid: string
  parentUuid: string | null
  type: 'user' | 'assistant'
  is_sidechain?: boolean
  timestamp: string
  model?: string
  usage?: TurnUsage
  text?: string
  tool_calls?: ToolCall[]
  tool_results?: Array<{ tool_use_id: string; content: string; is_error: boolean }>
  has_thinking?: boolean
  thinking_text?: string
  estimated_cost?: number
  turn_duration_ms?: number
  response_time_s?: number
  /** True when a later rewind dropped this turn from the conversation */
  discarded?: boolean
}

export interface CompactionEvent {
  uuid: string
  timestamp: string
  trigger: 'auto' | 'manual'
  pre_tokens: number
  summary?: string
  turn_index: number
}

export interface SummaryEvent {
  uuid: string
  summary: string
  leaf_uuid: string
}

export interface ReplayData {
  session_id: string
  slug?: string
  ai_title?: string
  version?: string
  git_branch?: string
  turns: ReplayTurn[]
  compactions: CompactionEvent[]
  summaries: SummaryEvent[]
  total_cost: number
}

// ─── Project Summary ──────────────────────────────────────────────────────────

export interface ProjectSummary {
  slug: string
  project_path: string
  display_name: string
  session_count: number
  total_messages: number
  total_duration_minutes: number
  total_lines_added: number
  total_lines_removed: number
  total_files_modified: number
  git_commits: number
  git_pushes: number
  estimated_cost: number
  input_tokens: number
  output_tokens: number
  languages: Record<string, number>
  tool_counts: Record<string, number>
  last_active: string
  first_active: string
  uses_mcp: boolean
  uses_task_agent: boolean
  branches: string[]
}

// ─── Project Trends ──────────────────────────────────────────────────────────

export interface ProjectTrendPoint {
  date: string
  sessions: number
  messages: number
  duration_minutes: number
  estimated_cost: number
  input_tokens: number
  output_tokens: number
  tool_calls: number
  agent_sessions: number
  mcp_sessions: number
  web_search_sessions: number
  tool_errors: number
}

export interface ProjectTrendDelta {
  sessions_pct: number | null
  estimated_cost_pct: number | null
  duration_pct: number | null
  tool_calls_pct: number | null
}

export interface ProjectTrend {
  slug: string
  project_path: string
  display_name: string
  current: ProjectTrendPoint
  previous: ProjectTrendPoint
  delta: ProjectTrendDelta
  series: ProjectTrendPoint[]
}

// ─── Tool Analytics ───────────────────────────────────────────────────────────

export interface ToolSummary {
  name: string
  category: string
  total_calls: number
  session_count: number
  error_count: number
}

export interface SkillSummary {
  name: string
  total_calls: number
  session_count: number
}

export interface McpServerSummary {
  server_name: string
  tools: Array<{ name: string; calls: number }>
  total_calls: number
  session_count: number
}

export interface VersionRecord {
  version: string
  session_count: number
  first_seen: string
  last_seen: string
}

export interface ToolsAnalytics {
  tools: ToolSummary[]
  skills: SkillSummary[]
  mcp_servers: McpServerSummary[]
  feature_adoption: Record<string, { sessions: number; pct: number }>
  versions: VersionRecord[]
  branches: Array<{ branch: string; turns: number }>
  error_categories: Record<string, number>
  total_tool_calls: number
  total_errors: number
}

// ─── Cost Analytics ───────────────────────────────────────────────────────────

export interface ModelCostBreakdown {
  model: string
  input_tokens: number
  output_tokens: number
  cache_write_tokens: number
  cache_read_tokens: number
  estimated_cost: number
  cache_savings: number
  cache_hit_rate: number
  /** Set when the pricing table has no entry for this model's release: the
   *  entry whose rates were used instead, so the cost is an estimate */
  priced_as?: string
}

export interface DailyCost {
  date: string
  costs: Record<string, number>
  total: number
}

export interface ProjectCost {
  slug: string
  display_name: string
  estimated_cost: number
  input_tokens: number
  output_tokens: number
}

/** One pricing table entry, in dollars per million tokens */
export interface RateRow {
  model: string
  input: number
  output: number
  cacheWrite: number
  cacheWrite1h: number
  cacheRead: number
}

export interface CostAnalytics {
  total_cost: number
  total_savings: number
  /** Sessions in range, and how many of them are priced from the table rather than by Claude Code */
  sessions: number
  sessions_estimated: number
  models: ModelCostBreakdown[]
  daily: DailyCost[]
  by_project: ProjectCost[]
  rates: RateRow[]
}

// ─── History ──────────────────────────────────────────────────────────────────

export interface HistoryEntry {
  display: string
  timestamp: number
  project: string
  sessionId?: string
}

// ─── Export ──────────────────────────────────────────────────────────────────

export interface ExportPayload {
  exportedAt: string
  version: string
  stats: StatsCache | null
  sessions: SessionMeta[]
  facets: Facet[]
  history: HistoryEntry[]
}

export interface ImportDiff {
  total_in_export: number
  already_present: number
  new_sessions: number
  sessions_to_add: SessionMeta[]
}

// ─── Team Mode ────────────────────────────────────────────────────────────────

/** How much detail a member shares in a team export. */
export type RedactionLevel = 'metrics' | 'titles'

export interface TeamMember {
  /** Display name chosen by the member (e.g. "Arindam" or git author name) */
  name: string
  /** Optional, for PR/commit attribution */
  email?: string
  /** Optional machine label to distinguish multiple machines per person */
  machine?: string
}

export interface TeamExportPayload {
  kind: 'cclens-team-export'
  version: string
  exportedAt: string
  member: TeamMember
  redaction: RedactionLevel
  /** Claude Code versions seen in this member's sessions */
  cc_versions: string[]
  sessions: SessionMeta[]
}

/** Per-member counts of sessions that used each Claude Code capability */
export interface TeamFeatureAdoption {
  plan_mode: number
  agents: number
  mcp: number
  web: number
  skills: number
}

/** One MCP server observed in team tool_counts, for governance review */
export interface TeamMcpServer {
  server: string
  total_calls: number
  members: string[]
}

export interface TeamMemberSummary {
  member: TeamMember
  exportedAt: string
  redaction: RedactionLevel
  session_count: number
  total_messages: number
  total_duration_minutes: number
  estimated_cost: number
  input_tokens: number
  output_tokens: number
  cache_read_tokens: number
  cache_write_tokens: number
  cache_hit_rate: number
  tool_errors: number
  uses_mcp_sessions: number
  uses_agent_sessions: number
  last_active: string
  first_active: string
  cc_versions: string[]
  top_projects: Array<{ name: string; sessions: number; cost: number }>
  models: Record<string, ModelUsage>
  adoption: TeamFeatureAdoption
  cost_per_session: number
}

export interface TeamDailyPoint {
  date: string
  /** member name → estimated cost that day */
  cost_by_member: Record<string, number>
  /** member name → session count that day */
  sessions_by_member: Record<string, number>
  total_cost: number
  total_sessions: number
}

export interface TeamAnalytics {
  source_dir: string
  member_count: number
  export_count: number
  total_cost: number
  total_sessions: number
  total_messages: number
  total_cache_savings: number
  members: TeamMemberSummary[]
  daily: TeamDailyPoint[]
  /** Claude Code version → members running it (version skew view) */
  version_skew: Array<{ version: string; members: string[] }>
  models: Record<string, ModelUsage>
  /** Every MCP server seen in member tool counts, most-used first */
  mcp_servers: TeamMcpServer[]
  errors: string[]
}

// ─── Agent Timeline ───────────────────────────────────────────────────────────

export type AgentOutcome = 'completed' | 'failed' | 'killed' | 'running' | 'unknown'

export interface TimeSegment {
  start: string
  end: string
}

export interface PromptTick {
  timestamp: string
  text: string
}

export interface AgentRun {
  id: string
  parent_id: string | null
  depth: number
  description: string
  agent_type: string
  model?: string
  prompt: string
  start: string
  end: string
  duration_ms: number
  turns: number
  usage: TurnUsage
  estimated_cost: number
  outcome: AgentOutcome
  /** Timestamps of SendMessage calls that continued this agent */
  nudges: string[]
  launch_tool_use_id?: string
  /** uuid of the assistant message in the orchestrator log that launched it (depth 1 only) */
  launch_turn_uuid?: string
  children_count: number
  // ─── Set when the agent was started by a Workflow run
  workflow_id?: string
  /** position of the agent() call in the run */
  workflow_index?: number
  workflow_phase?: string
  workflow_phase_index?: number
  workflow_state?: WorkflowAgentState
  workflow_error?: string
  workflow_attempt?: number
  /** why the previous attempt was retried, e.g. "stalled" */
  workflow_attempt_reason?: string
  workflow_tool_calls?: number
  workflow_result_preview?: string
  queued_at?: string
  /** false for rows synthesized from the run record (blocked, never started, transcript missing) */
  has_transcript?: boolean
}

export type WorkflowAgentState = 'done' | 'error' | 'blocked' | 'cached' | 'running' | 'queued'

export interface WorkflowPhase {
  /** 1-based, as in the run record */
  index: number
  title: string
  detail?: string
}

/** One Workflow tool run: <session>/workflows/wf_<id>.json plus <session>/subagents/workflows/wf_<id>/ */
export interface WorkflowRun {
  id: string
  name: string
  summary?: string
  status: AgentOutcome
  /** one per launch; a resume adds a new task id for the same run */
  task_ids: string[]
  attempts: number
  resumed: boolean
  launch_tool_use_id?: string
  /** uuid of the assistant message in the orchestrator log that launched it first */
  launch_turn_uuid?: string
  start: string
  end: string
  duration_ms: number
  phases: WorkflowPhase[]
  agent_count: number
  done_count: number
  error_count: number
  blocked_count: number
  running_count: number
  total_tokens?: number
  total_tool_calls?: number
  /** sum over the run's agents */
  estimated_cost: number
  error?: string
  script_path?: string
  default_model?: string
  /** the record is written when the run ends; false while it runs, or after a crash */
  has_record: boolean
}

export interface CappedText {
  text: string
  truncated: boolean
  total_chars: number
}

export interface WorkflowJournalEntry {
  type: string
  key?: string
  agent_id?: string
  label?: string
  phase?: string
  result?: CappedText
}

/** GET /api/sessions/[id]/workflows/[runId] */
export interface WorkflowRunDetail {
  id: string
  has_record: boolean
  name: string
  status: AgentOutcome
  summary?: string
  error?: string
  script_path?: string
  script?: CappedText
  args?: CappedText
  result?: CappedText
  logs: string[]
  phases: WorkflowPhase[]
  /** raw workflowProgress entries of the record, as written by Claude Code */
  progress: Record<string, unknown>[]
  default_model?: string
  total_tokens?: number
  total_tool_calls?: number
  start?: string
  end?: string
  duration_ms?: number
  journal: WorkflowJournalEntry[]
}

export type ContextEventType = 'compact' | 'clear' | 'rewind'

export interface ContextEvent {
  type: ContextEventType
  timestamp: string
  uuid: string
  /** compact */
  trigger?: 'auto' | 'manual'
  pre_tokens?: number
  post_tokens?: number
  duration_ms?: number
  /** rewind */
  rewound_to_uuid?: string
  discarded_turns?: number
}

export interface AgentTimeline {
  session_id: string
  start: string
  end: string
  orchestrator: {
    busy: TimeSegment[]
    prompts: PromptTick[]
  }
  agents: AgentRun[]
  workflows: WorkflowRun[]
  context_events: ContextEvent[]
}
