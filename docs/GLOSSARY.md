# Glossary

The project's ubiquitous language: one canonical name per domain concept, used the
same way in code, UI, docs and conversation. When a new concept appears, add it
here before it spreads under several names. Types live in `types/claude.ts` unless
another file is named. Product context is in [PRODUCT.md](./PRODUCT.md); data flow
and code layout in [ARCHITECTURE.md](./ARCHITECTURE.md).

Each entry: **term**: definition. *Code*: where it lives. *Not*: names to avoid,
competing names still in the code or UI (with their file), or concepts it is
confused with. Every competing name is also listed under
[Known naming mismatches](#known-naming-mismatches).

## Product

- **cc-tap**: the product, its npm package and its CLI. *Not*: "Claude Code Lens" (`app/layout.tsx`, `bin/cli.js`), "CC Tap" (`sidebar-logo.tsx`), "claude-code-lens", "cc-lens", "cc-board", "Claude Code Analytics" (page subtitles). The `~/.cc-lens/` folder, `CC_LENS_*` variables and `.cclens*.json` files keep the old name for compatibility; see [PRODUCT.md](./PRODUCT.md#principles).

## Sessions and turns

- **Session**: one Claude Code conversation, read from its top-level transcript `projects/<slug>/<session-id>.jsonl` with its sub-agent and workflow transcripts folded in. *Code*: `SessionMeta`; `ParsedSession`, `SessionRecord` in `lib/claude-reader.ts`. *Not*: the orchestrator, which is only the top-level transcript.
- **Transcript**: one JSONL file Claude Code writes for an agent; a session has one orchestrator transcript and one per sub-agent. *Code*: `TranscriptLine` in `lib/transcript-line.ts`; `readJSONLLines` in `lib/jsonl.ts`.
- **Project**: the working directory sessions ran in, identified by its **project slug**, the directory name Claude Code gives it under `~/.claude/projects/`. *Code*: `listProjectSlugs`, `resolveProjectPath` in `lib/claude-reader.ts` (reads `cwd` from a transcript, since `slugToPath` in `lib/decode.ts` is lossy). *Not*: the session slug.
- **Session slug**: the generated name Claude Code writes on a session's lines. *Code*: `ReplayData.slug`, `SessionWithFacet.slug`, `ParsedSession.slug_name`. *Not*: project slug; say which one, never bare "Slug" (`session-sidebar.tsx`, `app/projects/[slug]/page.tsx`).
- **Turn**: one `user` or `assistant` transcript line as shown in the replay. *Code*: `ReplayTurn`, built by `parseSessionReplay` in `lib/replay-parser.ts`. *Not*: a response. Several UI counts say "turn" for something else: the context chart's "Turn N" is the assistant-line ordinal (`ContextPoint.assistantOrdinal`, `context-chart.tsx`), `AgentRun.turns` and the agent sheet's "Turns" count responses, the sidebar's "Turn N" is a 0-based line index, and the Tools page's branch "turns" are lines carrying a `gitBranch`.
- **Response**: one API response, which Claude Code splits over several assistant lines that repeat its usage; its usage counts once, at its largest. *Code*: `responseKey` (message id plus request id), `ResponseTracker`, `maxUsage`, `responseUsageByLastLine` in `lib/response-usage.ts`. *Not*: "assistant message" (`SessionMeta.assistant_message_count` counts lines, and the session page captions it "Assistant messages" under "Turns").
- **Human prompt**: a user line a person typed, excluding tool results, meta lines, task notifications, `promptSource: 'system'` lines and text starting with `<`. *Code*: `humanPromptText` in `lib/transcript-scan.ts`; `PromptTick`.
- **Time window**: a `{ from, to }` range that narrows the Sessions list or a session page to part of a run, kept in the `from`/`to` URL params. *Code*: `TimeWindow`, `windowFromSearch` in `lib/time-window.ts`; `sliceSession` in `lib/session-ledger.ts`. *Not*: the Overview date range, a usage window, or "range" ("Clear range", "in this range"); the range filter's "5h window" preset is a time window, not the usage window.
- **History entry**: one line of `~/.claude/history.jsonl`, a prompt or slash command typed in any session. *Code*: `HistoryEntry`; `readHistory` in `lib/claude-reader.ts`. *Not*: "command" (the History page searches "commands"); a human prompt, which is read from transcripts.

## Agents and workflows

- **Orchestrator**: the agent of the top-level transcript, which the human talks to and which launches sub-agents. *Code*: `AgentTimeline.orchestrator`; `ORCHESTRATOR_KEY` in `agent-flame-chart.tsx`. *Not*: "main session", "main" (UI and `MainScan`, `main` in `lib/agent-timeline.ts`), or "parent agent" (a nested sub-agent can be a parent too).
- **Sub-agent**: an agent launched through the Agent/Task tool, with its transcript under `<session>/subagents/`. *Code*: `listSubagentFiles`, `AgentMeta` in `lib/subagent-files.ts`. *Not*: "Task agent" (`uses_task_agent`, the Tools page), "subagent" (the replay's sidechain badge), an **agent definition** (Workspace "Custom subagents"). The Agents tab says "agents" for top-level ones and "sub-agents" for nested ones only.
- **Agent definition**: a custom agent file in `~/.claude/agents/`, listed on the Workspace page. *Code*: `readConfigDir('agents')` in `lib/claude-reader.ts`. *Not*: a sub-agent, which is a run.
- **Agent run**: one agent's execution on the timeline: parent, depth, outcome, tokens, cost. *Code*: `AgentRun`, `AgentOutcome`; `parseAgentTimeline` in `lib/agent-timeline.ts`. An orchestrator `TaskStop` marks it `killed` (`TranscriptScan.stoppedTaskIds`).
- **Continuation**: a `SendMessage` to an agent that already exists. Continuations are collected from every transcript of the session, and the sender is not recorded. *Code*: `AgentRun.continued_at` (timestamps), from `TranscriptScan.sendMessageTimesByTarget` in `lib/transcript-scan.ts`. *Not*: "nudge" (`NUDGE_COLOR`), "message from parent agent/orchestrator/launcher" (the UI names a sender it does not know).
- **Workflow script**: the script the Workflow tool runs; each call is a workflow run. *Not*: a skill (the Workspace page calls skills "Reusable /slash workflows").
- **Workflow run**: one execution of a workflow script, id `wf_<id>`. *Code*: `WorkflowRun`, `WorkflowRunDetail`; `WORKFLOW_RUN_ID_RE` in `lib/subagent-files.ts`; `buildWorkflowRuns` in `lib/agent-timeline.ts`.
- **Workflow record**: the `workflows/wf_<id>.json` file Claude Code writes when a run ends; a running workflow has none. *Code*: `WorkflowRecord` in `lib/workflow-runs.ts`; `WorkflowRun.has_record`.
- **Workflow phase**: a titled step of a workflow run, numbered from 1. *Code*: `WorkflowPhase` (`number`, `title`); `AgentRun.workflow.phase`, `.phase_number`.
- **Workflow agent**: an agent run that belongs to a workflow run, with a workflow state besides its outcome; some exist only in the record, with no transcript and `agent_type` `'workflow-subagent'`. *Code*: `AgentRun.workflow` (`AgentWorkflowMembership`: id, index, phase, state, attempt, ...), `AgentRun.has_transcript`; `lib/workflow-agents.ts`. *Not*: every agent run; check `workflow`.
- **Workflow agent state**: `done`, `cached`, `error`, `blocked`, `running` or `queued`. *Code*: `WorkflowAgentState`; `WORKFLOW_STATE_LABEL` in `lib/workflow-agents.ts`. *Not*: "failed", the label shown for `error`, and also an `AgentOutcome`.

## Context

- **Context size**: the prompt tokens (input plus cache read and write) of an assistant line, plotted per line or over time. *Code*: `ContextPoint`, `buildContextSeries` in `lib/context-series.ts`.
- **Context limit**: the context window assumed for a model, from defaults or `~/.cc-lens/context.json`; percentages divide by it. *Code*: `contextLimit`, `FALLBACK_CONTEXT_LIMIT` in `lib/context-limits.ts`. *Not*: "max" ("% of max" on the Context tab), or the window a request actually negotiated, which is not recorded.
- **Autocompact band**: the context sizes at which the session's automatic compactions fired, drawn on the context chart. *Code*: `ContextMark`, `autocompactBand` in `lib/context-series.ts`.
- **Context event**: a point where the orchestrator's context was reset or cut: compaction, clear or rewind. Sub-agent transcripts are not scanned. *Code*: `ContextEvent`, `ContextEventType`; `findContextEvents` in `lib/agent-timeline.ts`. *Not*: "Context window events" (session page).
- **Compaction**: Claude Code summarising the conversation into a shorter context, automatically or by `/compact`, marked by a `compact_boundary` line. *Code*: `CompactionEvent` (replay), `ContextEvent` with `type: 'compact'`. *Not*: summary (`SummaryEvent`, a `summary` line); the replay still shows the latest summary line's text as the compaction's summary (`lib/replay-parser.ts`).
- **Clear**: a `/clear` command, which starts a fresh context. *Code*: `ContextEvent` with `type: 'clear'`.
- **Rewind**: a message re-parented to an earlier one, which discards the messages in between; the log has no marker for it. *Code*: `findRewinds` in `lib/agent-timeline.ts`; `ReplayTurn.discarded`, `ContextEvent.discarded_turns`.

## Cost

- **Estimated cost**: cost computed from recorded token usage and the rates in `lib/pricing.ts` (plus `~/.cc-lens/pricing.json` overrides), times the request multiplier. Where a reported cost exists, `estimated_cost` holds the calibrated value. *Code*: `estimated_cost` fields; `requestCost`, `sessionCost` in `lib/pricing.ts`. *Not*: a bill; "API value" (Wrapped); "Estimated Cost" on Overview, whose total mixes reported and estimated figures.
- **Request multiplier**: the factor for fast mode, US inference and long prompts applied to a response's base price. *Code*: `requestMultiplier` in `lib/pricing.ts`; `termsFlags` in `lib/session-ledger.ts`.
- **Reported cost**: the session total and per-model costs from Claude Code's `cost-state` line. It is accepted only when no model call follows the line, it has no unknown-model cost (`hasUnknownModelCost`) and its `startTime` is no later than every ledger row. *Code*: `readCostState`, `reportedCost`, `transcriptModelId` in `lib/reported-cost.ts`; `SessionMeta.reported_cost`. *Not*: estimated cost; the UI marks which one it shows.
- **Calibration**: scaling estimates to an accepted reported cost: a factor per model, then one session scale so the total equals the reported total. Time-window slices reuse the same factors; if the estimate is 0, the reported per-model costs are used directly. *Code*: `perModelFactors`, `sessionScale`, `calibration` in `lib/session-ledger.ts`. *Not*: the session page's "Estimated orchestrator spend in window", which is not calibrated.
- **Turn ledger**: a session's per-response usage, model and time arrays (one row per response, merged by `responseKey`, agent rows flagged) plus its user-line times, which let any time window be priced without re-reading the transcript. *Code*: `TurnLedger`, `LedgerBuilder`, `ledgerMetrics`, `sliceSession` in `lib/session-ledger.ts`. *Not*: per line or per turn, despite the name.
- **Fallback-priced model**: a model with no price entry of its own, charged at another entry's rates (`FALLBACK_MODEL` by default). *Code*: `pricedAs`, `fallbackPricedModels` in `lib/pricing.ts`; `FallbackPricedModel { model, priced_as }`. *Not*: "unpriced"; it does get a price, a borrowed one. `SessionWithFacet.unpriced_models` and `UnpricedModelsAlert` still use the old word.
- **Synthetic model**: `<synthetic>`, the model name on messages Claude Code writes itself, such as a limit notice; pricing, context curves, Insights and Wrapped skip it. *Code*: `isSyntheticModel` in `lib/pricing.ts`.
- **Agents cost**: the part of a session's tokens and cost spent by sub-agents and workflow agents. *Code*: `SessionMetrics.agents_tokens`, `agents_cost`; `agentsCost` in `lib/pricing.ts`. `SessionMetrics.orchestrator_assistant_message_count` and `orchestrator_tool_calls` count the orchestrator only; `SessionMeta.assistant_message_count` counts every line.
- **Cache hit rate**: cache-read tokens over input plus cache-read tokens. *Code*: `cacheEfficiency` in `lib/pricing.ts` (with `savedUSD` and the uncached baseline `wouldHavePaidUSD`). *Not*: Wrapped's `cache_hit_rate`, whose denominator also counts cache writes.
- **Monthly budget**: an optional spend target in the config; the Costs page warns when the month's projection exceeds it. *Code*: `monthly_budget_usd` in `lib/config.ts`; `BudgetAlertBanner`.
- **Spend anomaly**: a day whose estimated spend exceeds a multiple of the trailing daily median (and a minimum amount). *Code*: `SpendAnomaly`, `detectSpendAnomalies` in `lib/insights.ts`. *Not*: "Spend spike" (`budget-alert-banner.tsx`).
- **Insight**: a rule-based finding with a severity and estimated monthly savings, shown on the Insights page. *Code*: `Insight`, `InsightsReport` in `lib/insights.ts`.

## Usage and plans

- **Plan**: the Claude subscription tier a usage window is compared with: `pro`, `max5x`, `max20x` or `custom`. *Code*: `UsagePlan` in `lib/config.ts`; `ESTIMATED_PLAN_CAPS`, `planFromOrgType` in `lib/usage-windows.ts`. *Not*: a plan file (`~/.claude/plans/`, `readPlans`); "Max 20x" in `lib/insights.ts`, against "Max 20×" elsewhere.
- **Usage window**: the estimated 5-hour block (a fixed block from its first response) and 7-day window of spend, compared with a plan cap. Only top-level transcripts are read. *Code*: `computeFiveHourBlock`, `computeWeeklyWindow` in `lib/usage-windows.ts`; `getRecentTurns` in `lib/claude-reader.ts`; `app/api/usage`. *Not*: Anthropic's real usage figures, which cc-tap does not read; "session" ("5-Hour Session", "Session %", "session limit" on the Usage page), since a usage window spans many sessions.
- **Rate-limit hit**: a transcript line where Claude Code recorded a rejected 5-hour quota. *Code*: `RateLimitHit` (`atMs`, `resetsAtMs`) in `lib/claude-reader.ts`.
- **Rate-limit window**: rate-limit hits grouped by reset time, with an inferred start. *Code*: `UsageWindow` (`reset`, `inferred_start`), `app/api/usage-windows`. *Not*: a usage window, despite the type's name.

## Team and export

- **Export**: the private, unredacted `.cclens.json` backup of local analytics. *Code*: `ExportPayload`; `app/api/export`. *Not*: a team export.
- **Import preview**: the diff of an export against local sessions (new and already present); nothing is written. *Code*: `ImportDiff`; `app/api/import`. *Not*: "merge" ("Import / merge" on the Export page).
- **Team export**: a redacted metrics file `.cclens-team.json` of one member's sessions. *Code*: `TeamExportPayload` (`kind: 'cclens-team-export'`); `app/api/export/team`.
- **Redaction level**: `metrics` (default, no prompts) or `titles` (adds each session's first prompt). *Code*: `RedactionLevel`; `redactSession`, an allowlist producing `RedactedSession`, in `lib/redact.ts`.
- **Member / machine label**: who an export belongs to and which computer; the newest export per member and machine wins. *Code*: `TeamMember`; `latestExportPerMember`, `getTeamAnalytics` in `lib/team-reader.ts`.
- **Team dir**: the folder Team mode reads exports from, `CC_LENS_TEAM_DIR` or `~/.cc-lens/team/`. *Code*: `teamDir` in `lib/team-reader.ts`.
- **Hub / push**: a cc-tap instance that accepts exports over HTTP; `cc-tap push` builds an export locally and POSTs it there, and the hub redacts again before writing it to its team dir. *Code*: `runPush` in `bin/cli.js`; `app/api/team/push`. See [ARCHITECTURE.md](./ARCHITECTURE.md#team-mode).
- **Digest**: a terminal summary of recent spend, personal or `--team`. *Code*: `cc-tap digest` in `bin/cli.js`; `app/api/digest`.

## Capture

- **Live Capture**: the feature that records the API requests Claude Code sends, by pointing `ANTHROPIC_BASE_URL` at a local proxy. *Code*: `proxy/server.js`, started and reconciled by `lib/proxy-control.ts` (`reconcileProxyStatus`). See [ARCHITECTURE.md](./ARCHITECTURE.md#live-capture). *Not*: OTel capture, which is proposed, not on main.
- **Capture**: one forwarded request with its response, keyed by a `request_id` the proxy generates (a UUID, not Anthropic's request id) and matched to a session through the request's `metadata.user_id`. *Code*: `CaptureRow`, `CaptureSummary`, `CaptureDetail` in `types/inspector.ts`; `lib/inspector-db.ts`.
- **Inspector DB / payloads**: the SQLite index `~/.cc-lens/inspector.db` (schema `proxy/schema.sql`) and the gzipped bodies in `~/.cc-lens/payloads/`.
- **Raw API tab**: a session's captures, shown with the request anatomy view. *Code*: `components/sessions/raw-api/`.

## Tools and workspace

- **Tool category**: the group a tool name falls in (`file-io`, `shell`, `agent`, `web`, `planning`, `todo`, `skill`, `mcp`, `other`). *Code*: `ToolCategory`, `categorizeTool` in `lib/tool-categories.ts`. *Not*: a launch: `TaskCreate`, `TaskUpdate` and the other task-list tools are filed under `agent`.
- **Facet**: Claude Code's per-session goal and outcome analysis. *Code*: `Facet`, `SessionWithFacet.facet`; nothing reads or sets it today.

## Wrapped

- **Wrapped**: the yearly recap story with an archetype, a mastery rank and a share card, available for the current and the previous year. *Code*: `WrappedData` in `lib/wrapped.ts`; `app/wrapped/`; storage keys in `lib/wrapped-storage.ts`.
- **Wrapped season**: December to January 15, which picks the default year and shows the promotion. *Code*: `wrappedSeason` in `lib/wrapped.ts`. *Not*: when Wrapped is available.
- **Archetype**: the persona Wrapped assigns from the year's usage. *Code*: `Archetype` in `lib/wrapped.ts`. "The Orchestrator" archetype is about sub-agent use, not the orchestrator.
- **Mastery rank**: a letter grade from a usage score, revealed from `F` upward. *Code*: `RANKS`, `rankForScore`, `REVEAL_START` in `lib/wrapped.ts`. *Not*: "sub-agents dispatched" (Wrapped story), which counts `agent_count` including workflow agents.
- **Share card**: the exportable image of a year's Wrapped. *Code*: `RecapCard`, `SharePanel` in `components/wrapped/`.

## Known naming mismatches

Code or UI that disagrees with a term above, kept for a follow-up rename PR.

| Term | Competing name | Where |
| --- | --- | --- |
| cc-tap | "Claude Code Lens" / "CC Tap" / "claude-code-lens" / "cc-lens" / "cc-board" / "Claude Code Analytics" | `app/layout.tsx:43`, `bin/cli.js:51`; `components/layout/sidebar-logo.tsx:72`; `app/settings/page.tsx:85`, `app/tasks/page.tsx:141`, `app/plans/page.tsx:241`; `app/insights/page.tsx:112`, `app/team/page.tsx:107-108`; `app/usage/page.tsx:223`; `app/page.tsx:8`, `app/sessions/page.tsx:46` |
| Orchestrator | "main session" / "main $" / "main" / `main`, `MainScan` | `components/sessions/agents/orchestrator-sheet.tsx:44`; `app/sessions/[id]/page.tsx:265`; `components/sessions/session-table.tsx:399`; `lib/agent-timeline.ts:127, 224, 432` |
| Continuation | "Messages from parent agent" / "Messages from orchestrator"; "message(s) from launcher"; "Message sent to the agent by its launcher"; `NUDGE_COLOR` | `components/sessions/agents/agent-details-sheet.tsx:94`; `agent-flame-chart.tsx:415`; `agent-timeline-tab.tsx:61`; `agent-flame-chart.tsx:38` |
| Sub-agent | "Task Agents" / `uses_task_agent` (also set by `TodoWrite`, `Task*`) | `components/tools/feature-adoption-table.tsx:7`; `types/claude.ts:72`, `lib/claude-reader.ts:206` |
| Sub-agent | "subagent" (sidechain badge); "subagents or tasks" | `components/sessions/replay/turn-cards.tsx:24`, `session-sidebar.tsx:192`; `app/team/page.tsx:29` |
| Sub-agent | "agents" = top-level, "sub-agents" = nested | `components/sessions/agents/agent-timeline-tab.tsx:168-171`, `orchestrator-sheet.tsx:54` |
| Sub-agent | "sub-agents dispatched" counts all agents incl. workflow agents | `components/wrapped/story.tsx:438`, `lib/wrapped.ts:198` |
| Agent definition | "Custom subagents" / "Subagents (" | `app/workspace/page.tsx:116, 195` |
| Session slug | bare "Slug" | `components/sessions/session-sidebar.tsx:165`, `app/projects/[slug]/page.tsx:188` |
| Turn | context chart "Turn N" = `assistantOrdinal` | `components/sessions/context/context-chart.tsx:102, 328` |
| Turn | "Turn {turn_index}", 0-based over all lines | `components/sessions/session-sidebar.tsx:141` |
| Turn | "Turns" / "assistant turns" = responses | `components/sessions/agents/agent-details-sheet.tsx:77, 164` |
| Turn | "Turns" card captioned "Assistant messages", counting lines | `app/sessions/[id]/page.tsx:232` |
| Turn | branch "turns" = lines carrying `gitBranch` | `app/tools/page.tsx:251`, `types/claude.ts:331` |
| Time window | "5h window" preset; "Clear range"; "in this range" | `components/sessions/range-filter.tsx:91, 42`; `session-table.tsx:192` |
| History entry | "Search commands…" | `app/history/page.tsx:81` |
| Context limit | "% of max" | `components/sessions/context/context-tab.tsx:168`, `agent-context-panel.tsx:48` |
| Context event | "Context window events" | `app/sessions/[id]/page.tsx:311` |
| Compaction | summary text borrowed from the latest `summary` line | `lib/replay-parser.ts:67` |
| Workflow agent state | `error` shown as "failed" | `lib/workflow-agents.ts:6` |
| Workflow script | skills as "Reusable /slash workflows" | `app/workspace/page.tsx:114` |
| Estimated cost | "Estimated Cost" mixing reported and estimated; "api value" | `app/overview-client.tsx:397`; `components/wrapped/story.tsx:406` |
| Calibration | "Estimated orchestrator spend in window", uncalibrated | `app/sessions/[id]/page.tsx:263` |
| Fallback-priced model | `unpriced_models`, `UnpricedModelsAlert` | `types/claude.ts:130`; `components/costs/unpriced-models-alert.tsx:11` |
| Cache hit rate | Wrapped denominator includes cache writes | `lib/wrapped.ts:395, 412` |
| Spend anomaly | "Spend spike" | `components/costs/budget-alert-banner.tsx:38` |
| Plan | "Max 20x" vs "Max 20×" | `lib/insights.ts:145` vs `lib/usage-windows.ts:33` |
| Usage window | "5-Hour Session", "Rolling session window", "Current 5-hour block", "Weekly allowance"; "Session %"; "session limit" | `app/usage/page.tsx:205-206, 124, 212`; `components/usage/usage-controls.tsx:140`; `components/usage/usage-alerts.tsx:84` |
| Rate-limit window | `UsageWindow` | `types/claude.ts:154` |
| Import preview | "Import / merge" | `app/export/page.tsx:401` |
| Tool category | `TaskCreate` etc. filed as `agent` | `lib/tool-categories.ts:25` |
