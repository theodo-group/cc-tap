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
  cacheCreation1hInputTokens?: number
  costUSD: number
  webSearchRequests: number
}

export interface ReportedCost {
  total: number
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

export interface SessionMeta {
  session_id: string
  project_path: string
  start_time: string
  last_activity?: string
  duration_minutes: number
  active_minutes?: number
  user_message_count: number
  assistant_message_count: number
  tool_counts: Record<string, number>
  skill_counts?: Record<string, number>
  cli_counts?: Record<string, number>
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
  model_usage?: Record<string, ModelUsage>
  agent_model_usage?: Record<string, ModelUsage>
  reported_cost?: ReportedCost | null
  agent_count?: number
}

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

export interface SessionMetrics {
  input_tokens: number
  output_tokens: number
  cache_read_input_tokens: number
  cache_creation_input_tokens: number
  user_message_count: number
  orchestrator_assistant_message_count: number
  orchestrator_tool_calls: number
  duration_minutes: number
  active_minutes: number
  agents_tokens: number
  agents_cost: number
  model_usage: Record<string, ModelUsage>
  estimated_cost: number
}

export interface SessionSlice extends SessionMetrics {
  from: number
  to: number
  partial: boolean
}

export interface FallbackPricedModel {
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
  unpriced_models?: FallbackPricedModel[]
  slug?: string
  ai_title?: string
  version?: string
  git_branch?: string
  has_compaction?: boolean
  has_thinking?: boolean
  slice?: SessionSlice
}

export interface SessionsWindowSummary {
  from: number
  to: number
  sessions: number
  tokens: number
  cost: number
}

export interface SessionsResponse {
  sessions: SessionWithFacet[]
  total: number
  window_summary?: SessionsWindowSummary
}

export interface RateLimitWindow {
  reset: number
  inferred_start: number
  first_hit_at: number
  sessions: number
}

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

export interface ProjectSummary {
  slug: string
  project_path: string
  display_name: string
  session_count: number
  total_messages: number
  total_duration_minutes: number
  total_active_minutes: number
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

export interface ModelCostBreakdown {
  model: string
  input_tokens: number
  output_tokens: number
  cache_write_tokens: number
  cache_read_tokens: number
  estimated_cost: number
  cache_savings: number
  cache_hit_rate: number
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
  sessions: number
  sessions_estimated: number
  models: ModelCostBreakdown[]
  daily: DailyCost[]
  by_project: ProjectCost[]
  rates: RateRow[]
}

export interface HistoryEntry {
  display: string
  timestamp: number
  project: string
  sessionId?: string
}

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

export type RedactionLevel = 'metrics' | 'titles'

export interface TeamMember {
  name: string
  email?: string
  machine?: string
}

export interface TeamExportPayload {
  kind: 'cclens-team-export'
  version: string
  exportedAt: string
  member: TeamMember
  redaction: RedactionLevel
  cc_versions: string[]
  sessions: SessionMeta[]
}

export interface TeamFeatureAdoption {
  plan_mode: number
  agents: number
  mcp: number
  web: number
  skills: number
}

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
  cost_by_member: Record<string, number>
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
  version_skew: Array<{ version: string; members: string[] }>
  models: Record<string, ModelUsage>
  mcp_servers: TeamMcpServer[]
  errors: string[]
}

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
  continued_at: string[]
  launch_tool_use_id?: string
  launch_turn_uuid?: string
  children_count: number
  workflow?: AgentWorkflowMembership
  queued_at?: string
  has_transcript?: boolean
}

export interface AgentWorkflowMembership {
  id: string
  index?: number
  phase?: string
  phase_number?: number
  state?: WorkflowAgentState
  error?: string
  attempt?: number
  attempt_reason?: string
  tool_calls?: number
  result_preview?: string
}

export type WorkflowAgentState = 'done' | 'error' | 'blocked' | 'cached' | 'running' | 'queued'

export interface WorkflowPhase {
  number: number
  title: string
  detail?: string
}

export interface WorkflowRun {
  id: string
  name: string
  summary?: string
  status: AgentOutcome
  task_ids: string[]
  attempts: number
  resumed: boolean
  launch_tool_use_id?: string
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
  queued_count: number
  total_tokens?: number
  total_tool_calls?: number
  estimated_cost: number
  error?: string
  script_path?: string
  default_model?: string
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
  progress: Record<string, unknown>[]
  default_model?: string
  total_tokens?: number
  total_tool_calls?: number
  start?: string
  end?: string
  duration_ms?: number
  journal: WorkflowJournalEntry[]
}

interface ContextEventBase {
  timestamp: string
  uuid: string
}

export type ContextEvent =
  | (ContextEventBase & { type: 'compact'; trigger: 'auto' | 'manual'; pre_tokens?: number; post_tokens?: number; duration_ms?: number })
  | (ContextEventBase & { type: 'clear' })
  | (ContextEventBase & { type: 'rewind'; rewound_to_uuid: string; discarded_turns: number })

export type ContextEventType = ContextEvent['type']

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

export type SettingsScope = 'managed' | 'local' | 'project' | 'user'

export interface SettingsLayer {
  scope: SettingsScope
  path: string
  exists: boolean
  error?: string
  settings: Record<string, unknown>
}

export interface EffectiveSetting {
  path: string[]
  value: unknown
  scopes: SettingsScope[]
  overridden: { scope: SettingsScope; value: unknown }[]
}

export type RetentionDue = 'overdue' | 'this_week' | 'later'

export interface RetentionSession {
  session_id: string
  project_path: string
  first_prompt: string
  ai_title?: string
  git_branch?: string
  last_activity: string
  user_message_count: number
  expires_at: string
  expires_in_hours: number
  due: RetentionDue
}

export interface RetentionBucket {
  from_day: number
  to_day: number
  count: number
  this_week: number
}

export interface RetentionForecast {
  period_days: number
  is_default: boolean
  invalid_value?: unknown
  oldest_activity?: string
  session_count: number
  overdue: number
  expiring_this_week: number
  soonest: RetentionSession[]
  timeline: RetentionBucket[]
}

export interface StorageEntry {
  name: string
  bytes: number
}

export interface ProjectStorage {
  slug: string
  path: string
  bytes: number
}

export interface ClaudeStorage {
  total_bytes: number
  entries: StorageEntry[]
  projects: ProjectStorage[]
}

export type McpScope = 'user' | 'local' | 'project'
export type McpTransport = 'stdio' | 'http' | 'sse' | 'unknown'

export interface McpServerInfo {
  name: string
  scope: McpScope
  project?: string
  transport: McpTransport
  target: string
}

export type ClaudeDirSource = 'default' | 'env' | 'demo'

export interface AppSettings {
  version?: string
  claude_dir: string
  claude_dir_source: ClaudeDirSource
  state_dir: string
  state_dir_from_env: boolean
  bind_host?: string
  allowed_hosts: string[]
  monthly_budget_usd?: number
  usage_plan?: string
  pricing_overrides: string[]
  context_overrides: string[]
  fallback_priced: FallbackPricedModel[]
  capture: {
    running: boolean
    port?: number
    upstream: string
    retention_days: number
    retention_bytes: number
    stored_bytes: number
  }
  team: {
    dir: string
    files: number
    token_set: boolean
  }
}

export interface SettingsResponse {
  retention: RetentionForecast
  storage: ClaudeStorage
  app: AppSettings
}

export interface EffectiveSettingsResponse {
  project?: { slug: string; path: string }
  layers: SettingsLayer[]
  effective: EffectiveSetting[]
}
