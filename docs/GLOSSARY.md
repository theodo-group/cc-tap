# Glossary

The project's ubiquitous language: one canonical name per domain concept, used the
same way in code, UI, docs and conversation. When a new concept appears, add it
here before it spreads under several names. Types live in `types/claude.ts` unless
another file is named. Product context is in [PRODUCT.md](./PRODUCT.md); code
layout in [ARCHITECTURE.md](./ARCHITECTURE.md).

Each entry: **term**: definition. *Code*: where it lives. *Not*: names to avoid or
concepts it is confused with.

## Sessions and turns

- **Session**: one Claude Code conversation, read from its top-level transcript `projects/<slug>/<session-id>.jsonl` with its sub-agent and workflow transcripts folded in. *Code*: `SessionMeta`; `ParsedSession`, `SessionRecord` in `lib/claude-reader.ts`. *Not*: the orchestrator, which is only the top-level transcript.
- **Transcript**: one JSONL file Claude Code writes for an agent; a session has one orchestrator transcript and one per sub-agent. *Code*: `TranscriptLine` in `lib/transcript-line.ts`; `readJSONLLines` in `lib/jsonl.ts`.
- **Project**: the working directory sessions ran in, identified by its **project slug**, the directory name Claude Code gives it under `~/.claude/projects/`. *Code*: `listProjectSlugs`, `resolveProjectPath` in `lib/claude-reader.ts` (reads `cwd` from a transcript, since `slugToPath` in `lib/decode.ts` is lossy). *Not*: the session slug.
- **Session slug**: the generated name Claude Code writes on a session's lines. *Code*: `ReplayData.slug`, `SessionWithFacet.slug`. *Not*: project slug; say which one, never bare "slug".
- **Turn**: one `user` or `assistant` transcript line as shown in the replay. *Code*: `ReplayTurn`, built by `parseSessionReplay` in `lib/replay-parser.ts`. *Not*: a response. The context chart's "Turn N" counts assistant turns only (`ContextPoint.turn`), and `AgentRun.turns` counts an agent's responses.
- **Response**: one API response, which Claude Code splits over several assistant lines that repeat its usage; its usage counts once. *Code*: `responseKey` (message id plus request id) in `lib/response-usage.ts`.
- **Human prompt**: a user line a person typed, excluding tool results, meta lines and task notifications. *Code*: `isHumanPrompt` in `lib/transcript-scan.ts`; `PromptTick`.
- **Time window**: a `{ from, to }` range that narrows a session to part of its run, kept in the `from`/`to` URL params. *Code*: `TimeWindow`, `windowFromSearch` in `lib/time-window.ts`; `sliceSession` in `lib/session-ledger.ts`. *Not*: the Overview date range, or a usage window.

## Agents and workflows

- **Orchestrator**: the agent of the top-level transcript, which the human talks to and which launches sub-agents. *Code*: `AgentTimeline.orchestrator`. *Not*: "main session" or "parent agent" (a nested sub-agent can be a parent too).
- **Sub-agent**: an agent launched through the Agent/Task tool, with its transcript under `<session>/subagents/`. *Code*: `listSubagentFiles`, `AgentMeta` in `lib/subagent-files.ts`.
- **Agent run**: one sub-agent's execution on the timeline: parent, depth, outcome, tokens, cost. *Code*: `AgentRun`, `AgentOutcome`; `parseAgentTimeline` in `lib/agent-timeline.ts`.
- **Continuation**: a `SendMessage` the orchestrator sends to an agent that already exists. *Code*: `AgentRun.nudges` (timestamps), collected in `lib/transcript-scan.ts`.
- **Workflow run**: one execution of a Workflow tool script, id `wf_<id>`. *Code*: `WorkflowRun`, `WorkflowRunDetail`; `WORKFLOW_RUN_ID_RE` in `lib/subagent-files.ts`; `buildWorkflowRuns` in `lib/agent-timeline.ts`.
- **Workflow record**: the `workflows/wf_<id>.json` file Claude Code writes when a run ends; a running workflow has none. *Code*: `WorkflowRecord` in `lib/workflow-runs.ts`; `WorkflowRun.has_record`.
- **Workflow phase**: a titled step of a workflow run, ordered by `index`. *Code*: `WorkflowPhase`; `AgentRun.workflow_phase`.
- **Workflow agent**: an agent run that belongs to a workflow run, with a workflow state besides its outcome; some exist only in the record and have no transcript. *Code*: `AgentRun.workflow_id` and the other `workflow_*` fields, `WorkflowAgentState`, `has_transcript`; `lib/workflow-agents.ts`. *Not*: every agent run; check `workflow_id`.

## Context

- **Context size**: the prompt tokens of an assistant turn, plotted per turn or over time. *Code*: `ContextPoint`, `buildContextSeries` in `lib/context-series.ts`.
- **Context limit**: the context window assumed for a model, from defaults or `~/.cc-lens/context.json`; percentages divide by it. *Code*: `contextLimit`, `FALLBACK_CONTEXT_LIMIT` in `lib/context-limits.ts`. *Not*: the window a request actually negotiated, which is not recorded.
- **Context event**: a point where the context was reset or cut: compaction, clear or rewind. *Code*: `ContextEvent`, `ContextEventType`; `findContextEvents` in `lib/agent-timeline.ts`.
- **Compaction**: Claude Code summarising the conversation into a shorter context, automatically or by `/compact`, marked by a `compact_boundary` line. *Code*: `CompactionEvent` (replay), `ContextEvent` with `type: 'compact'`. *Not*: summary (`SummaryEvent`, a `summary` line).
- **Clear**: a `/clear` command, which starts a fresh context. *Code*: `ContextEvent` with `type: 'clear'`.
- **Rewind**: a message re-parented to an earlier one, which discards the messages in between; the log has no marker for it. *Code*: `findRewinds` in `lib/agent-timeline.ts`; `ReplayTurn.discarded`, `ContextEvent.discarded_turns`.

## Cost and usage

- **Estimated cost**: cost computed from recorded token usage and the rates in `lib/pricing.ts` (plus `~/.cc-lens/pricing.json` overrides). *Code*: `estimated_cost` fields; `requestCost`, `sessionCost`. *Not*: a bill.
- **Reported cost**: the session total from Claude Code's `cost-state` line, used instead of the estimate only when it covers every turn and has no unknown-model cost. *Code*: `readCostState`, `reportedCost` in `lib/reported-cost.ts`; `SessionMeta.reported_cost`. *Not*: estimated cost; the UI marks which one it shows.
- **Fallback-priced model**: a model with no price entry of its own, charged at another entry's rates. *Code*: `pricedAs`, `FALLBACK_MODEL`, `unpricedModels` in `lib/pricing.ts`; `UnpricedModel { model, priced_as }`, `unpriced_models`. *Not*: "unpriced"; it does get a price, a borrowed one.
- **Synthetic model**: `<synthetic>`, the model name on messages Claude Code writes itself, such as a limit notice; pricing, context curves, Insights and Wrapped skip it.
- **Turn ledger**: a session's per-line usage, model and timestamp arrays, which let any time window be priced without re-reading the transcript. *Code*: `TurnLedger`, `LedgerBuilder`, `ledgerMetrics` in `lib/session-ledger.ts`.
- **Agents cost**: the part of a session's tokens and cost spent by sub-agents. *Code*: `SessionMetrics.agents_tokens`, `agents_cost`; `agentsCost` in `lib/pricing.ts`. `assistant_message_count` and `tool_calls` in `SessionMetrics` count the orchestrator only.
- **Usage window**: the estimated 5-hour block and 7-day window of spend, compared with a plan cap. *Code*: `computeFiveHourBlock`, `computeWeeklyWindow`, `PLAN_PRESETS` in `lib/usage-windows.ts`; `app/api/usage`. *Not*: Anthropic's real usage figures, which cc-tap does not read.
- **Rate-limit hit**: a transcript line where Claude Code recorded a rejected 5-hour quota, grouped by reset time. *Code*: `RateLimitHit` in `lib/claude-reader.ts`; `UsageWindow`; `app/api/usage-windows`.

## Team

- **Team export**: a redacted metrics file `.cclens-team.json` of one member's sessions. *Code*: `TeamExportPayload` (`kind: 'cclens-team-export'`); `app/api/export/team`. *Not*: the general export `.cclens.json` (`ExportPayload`), which is private and not redacted.
- **Redaction level**: `metrics` (default, no prompts) or `titles` (adds each session's first prompt). *Code*: `RedactionLevel`; `redactSession`, an allowlist, in `lib/redact.ts`.
- **Member / machine label**: who an export belongs to and which computer; the newest export per member and machine wins. *Code*: `TeamMember`; `getTeamAnalytics` in `lib/team-reader.ts`.
- **Team dir**: the folder Team mode reads exports from, `CC_LENS_TEAM_DIR` or `~/.cc-lens/team/`. *Code*: `teamDir` in `lib/team-reader.ts`.
- **Hub / push**: a cc-tap instance that accepts exports over HTTP; `cc-tap push` builds an export locally and POSTs it there, and the hub redacts again before writing it to its team dir. *Code*: `runPush` in `bin/cli.js`; `app/api/team/push`.
- **Digest**: a terminal summary of recent spend, personal or `--team`. *Code*: `cc-tap digest` in `bin/cli.js`; `app/api/digest`.

## Capture

- **Live Capture**: the feature that records the API requests Claude Code sends, by pointing `ANTHROPIC_BASE_URL` at a local proxy. *Code*: `proxy/server.js`, started by `lib/proxy-control.ts`. *Not*: OTel capture, which is proposed, not on main.
- **Capture**: one forwarded request with its response, keyed by `request_id` and matched to a session through the request's `metadata.user_id`. *Code*: `CaptureRow`, `CaptureSummary`, `CaptureDetail` in `types/inspector.ts`; `lib/inspector-db.ts`.
- **Inspector DB / payloads**: the SQLite index `~/.cc-lens/inspector.db` (schema `proxy/schema.sql`) and the gzipped bodies in `~/.cc-lens/payloads/`.
- **Raw API tab**: a session's captures, shown with the request anatomy view. *Code*: `components/sessions/raw-api/`.

## Stats pages

- **Wrapped**: the yearly recap story with an archetype, a mastery rank and a share card, shown from December to January 15. *Code*: `WrappedData`, `wrappedSeason` in `lib/wrapped.ts`; `app/wrapped/`; storage keys in `lib/wrapped-storage.ts`.
