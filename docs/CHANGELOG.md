# Changelog

All notable changes to this project will be documented in this file.

This project follows a simple changelog format:

- `Added` for new features
- `Changed` for updates to existing behavior
- `Fixed` for bug fixes
- `Security` for vulnerability fixes or privacy hardening

## [0.13.1](https://github.com/theodo-group/cc-tap/compare/v0.13.0...v0.13.1) (2026-12-17)


### Bug Fixes

* **wrapped:** rescale the mastery axes and count CLI programs in the toolbox ([#86](https://github.com/theodo-group/cc-tap/issues/86)) ([0537aa0](https://github.com/theodo-group/cc-tap/commit/0537aa0ae7ee1457d75abd122422cef38fe7520f))

## [0.13.0](https://github.com/theodo-group/cc-tap/compare/v0.12.0...v0.13.0) (2026-12-17)


### Features

* **nav:** choose which pages show in the sidebar ([#54](https://github.com/theodo-group/cc-tap/issues/54)) ([02e0e5a](https://github.com/theodo-group/cc-tap/commit/02e0e5a2376945a0d51dde8afd038c8ebc7d22e4))
* **nav:** group the sidebar into four sections ([#38](https://github.com/theodo-group/cc-tap/issues/38)) ([6dd273b](https://github.com/theodo-group/cc-tap/commit/6dd273b0a4deafd354a7e19b0a6fbc99bb6d329d))
* **sessions:** add a Diagnosis list that names what explains a session ([#62](https://github.com/theodo-group/cc-tap/issues/62)) ([021d592](https://github.com/theodo-group/cc-tap/commit/021d592a5a83ae69285c8833c25c6268929c1c46))
* **sessions:** share a session as a zip that carries its own instructions ([#69](https://github.com/theodo-group/cc-tap/issues/69)) ([e22b1c8](https://github.com/theodo-group/cc-tap/commit/e22b1c8887d214a3f1d91a2054689cb1f797d56a))
* **sessions:** share one session as a redacted bundle a colleague can open ([#39](https://github.com/theodo-group/cc-tap/issues/39)) ([cbb4965](https://github.com/theodo-group/cc-tap/commit/cbb4965affe4535c6d7208b38b99d598a249fde0))
* **settings:** show session deletion, settings in effect per project, storage and cc-tap config ([#61](https://github.com/theodo-group/cc-tap/issues/61)) ([5d80eea](https://github.com/theodo-group/cc-tap/commit/5d80eea0aa31b7c4bfbdcc6f534f0ec4d9d87558))
* **settings:** show when sessions are deleted on a timeline ([#78](https://github.com/theodo-group/cc-tap/issues/78)) ([b911ee1](https://github.com/theodo-group/cc-tap/commit/b911ee19bc082f7e92374a3ebfe8143dd539be4e))
* **ui:** design review and a new palette on tokens only ([#64](https://github.com/theodo-group/cc-tap/issues/64)) ([999fc25](https://github.com/theodo-group/cc-tap/commit/999fc25621f8a832ccaa6f6d6353b1f8ed782d3f))
* **ui:** give every clickable a pointer cursor and a visible hover effect ([#71](https://github.com/theodo-group/cc-tap/issues/71)) ([3d6661b](https://github.com/theodo-group/cc-tap/commit/3d6661bd1ec6d64c823bc6da6ef61982fecb9310))
* **ui:** mark a dev server with a hazard stripe, a branch tag and its tab title ([#76](https://github.com/theodo-group/cc-tap/issues/76)) ([7936ee7](https://github.com/theodo-group/cc-tap/commit/7936ee7ee0a5d193351f2da95ae0be34e484c52f))
* **wrapped:** add eight archetypes and cap archetype scores ([#79](https://github.com/theodo-group/cc-tap/issues/79)) ([5d60613](https://github.com/theodo-group/cc-tap/commit/5d60613724c0fe01904b2b9203750a46ff74886c))
* **wrapped:** turn Wrapped into a story with a rank reveal, a share card and sound ([#37](https://github.com/theodo-group/cc-tap/issues/37)) ([4996363](https://github.com/theodo-group/cc-tap/commit/4996363a4f86001616278136c23dce3b43295f07))


### Bug Fixes

* block DNS rebinding and cross-site writes, and fix five other review findings ([#57](https://github.com/theodo-group/cc-tap/issues/57)) ([b1f9ade](https://github.com/theodo-group/cc-tap/commit/b1f9ade661a3935346235cb873b6c35d62471360))
* browser QA findings on agents, the flame chart and replay search ([#53](https://github.com/theodo-group/cc-tap/issues/53)) ([1627172](https://github.com/theodo-group/cc-tap/commit/1627172f58abbf85247fffe5eb300a490fce366d))
* **build:** inline the search highlight rules in the root layout ([#75](https://github.com/theodo-group/cc-tap/issues/75)) ([0f099aa](https://github.com/theodo-group/cc-tap/commit/0f099aa0c0ee77b48fe006af2a70465e9004721a))
* **dashboard:** stop polling when the server status returns 410 ([#81](https://github.com/theodo-group/cc-tap/issues/81)) ([d51a9b4](https://github.com/theodo-group/cc-tap/commit/d51a9b4b87dc5c9e7f2cc50688eb53864d299672))
* date picker range, duration rounding, plurals and the Raw API proxy message ([#46](https://github.com/theodo-group/cc-tap/issues/46)) ([31a2e1f](https://github.com/theodo-group/cc-tap/commit/31a2e1fe48465c1cdd985f3a1e5842c01fc5b6bc))
* **demo:** isolate demo mode from real cc-tap data and generate agents and workflow runs ([#47](https://github.com/theodo-group/cc-tap/issues/47)) ([337aecc](https://github.com/theodo-group/cc-tap/commit/337aeccfa460114b3e80fe82569453269a33bf40))
* **deps:** bump next to 16.5.3 and disable the image optimiser ([#84](https://github.com/theodo-group/cc-tap/issues/84)) ([0bc9349](https://github.com/theodo-group/cc-tap/commit/0bc9349b5f76a15721093b112b5b580c4138c37b))
* **dev:** allow 127.0.0.1 as a dev origin so the app hydrates there ([#67](https://github.com/theodo-group/cc-tap/issues/67)) ([2122f42](https://github.com/theodo-group/cc-tap/commit/2122f42c5c4d2c8f72158b9ef9277602dca4f3b7))
* **dev:** keep transcript caches on globalThis so recompiles share one copy ([#40](https://github.com/theodo-group/cc-tap/issues/40)) ([9cd971e](https://github.com/theodo-group/cc-tap/commit/9cd971e96f4544ea6e4148d7957080aee5f7fbb1))
* **search:** list every page in ⌘K, restyle it and tighten matching ([#55](https://github.com/theodo-group/cc-tap/issues/55)) ([b47bf7c](https://github.com/theodo-group/cc-tap/commit/b47bf7c04f45ba48dd383ecad20bf2c9ec514115))
* **sessions:** theme the window picker, stop the empty thinking toggle and steady the tool row ([#72](https://github.com/theodo-group/cc-tap/issues/72)) ([ab051d4](https://github.com/theodo-group/cc-tap/commit/ab051d484057dc0bc3edfc09ef36f83886816c5b))
* **sidebar:** centre the More toggle hover and keep its width when the list scrolls ([#77](https://github.com/theodo-group/cc-tap/issues/77)) ([09ae825](https://github.com/theodo-group/cc-tap/commit/09ae825650940382bcf2576d42c5dbc19b42134e))
* sub-agent detection, Wrapped cache hit rate, compaction summaries ([#51](https://github.com/theodo-group/cc-tap/issues/51)) ([f342be0](https://github.com/theodo-group/cc-tap/commit/f342be062a52cc6fbd2aa8b0310952f31f074585))
* **ui:** make dark-mode charts readable and rework pagination ([#70](https://github.com/theodo-group/cc-tap/issues/70)) ([7e5be2f](https://github.com/theodo-group/cc-tap/commit/7e5be2fa926743c847941d1bc8cfcc1494fc3fcb))
* **ui:** move animations off layout and trim dashboard motion ([#58](https://github.com/theodo-group/cc-tap/issues/58)) ([c669df8](https://github.com/theodo-group/cc-tap/commit/c669df83f15bc4fc418f8dd2a5c01e8250a239a4))
* **wrapped:** slow the intro, label the peak hour and tease a rank G ([#80](https://github.com/theodo-group/cc-tap/issues/80)) ([7f51d93](https://github.com/theodo-group/cc-tap/commit/7f51d933100f62852e1b5c99b20b1f479b907ba2))

## [0.12.0](https://github.com/theodo-group/cc-tap/compare/v0.11.0...v0.12.0) (2026-11-25)

Syncs upstream [Arindam200/cc-lens](https://github.com/Arindam200/cc-lens) `main` (0.4.1 and later) into the cc-tap fork.

### Added

- **Fable 5.2 and Mythos 5.2 rates** ($8 / $40, 1-hour cache writes $16, cache reads $0.20, fast mode 2×), checked against Anthropic's pricing page as of 2026-11. Fable 5.2 sessions were previously charged through the `claude-fable-5` prefix at $10 / $50 with $1.00 cache reads, and fast-mode turns at standard rates. Mythos models now get the 1M context window instead of the 200k fallback.
- From upstream: skill (slash-command) invocations ranked on the Tools page, parsed from `Skill` tool calls.
- From upstream: a usage headroom gauge for the 5-hour and 7-day windows, with reset pings and cap warnings. Its per-turn scan counts each API response once, like the rest of cc-tap.
- From upstream: `--demo` mode with a sample dataset, served by default on hosted (Vercel) deploys.
- From upstream: CLI flags `--host`, `--port`, `--help` and `--version`.
- **Served under a path prefix.** `CC_TAP_BASE_PATH=/relay/cc-tap npm run build:dist` builds cc-tap for that prefix (Next's `basePath`), for a proxy that forwards it as-is: pages, assets, links and every API call stay under it, and the CLI opens the prefixed address and calls its own API there. Hand-written `fetch` calls, which Next does not prefix, go through `apiFetch` (`lib/base-path.ts`), and a lint rule refuses a bare `fetch` in client code. Without the variable nothing changes.
- **Unpriced models are flagged rather than silently estimated.** A model with no price entry of its own used to be charged at another entry's rates without a word: the default `claude-opus-4-8` for an unknown id, or an older release's through the id prefix (`claude-opus-5-5` borrowing `claude-opus-5`). The Costs page now opens with an alert naming each such model and the rates used, marks it `est.` in the per-model table, and the session page's Cost card carries the same warning for the models that session used. Adding an entry keyed on the model id to `~/.cc-lens/pricing.json` clears it. The costs API reports it as `priced_as` on the model, the session API as `unpriced_models`.

### Changed

- From upstream: dashboard redesign with a Linear-style theme, mount transitions, and a reworked memory page and wrapped card.
- From upstream: the CLI binds to `127.0.0.1` by default instead of reading the shell's `HOSTNAME`.
- **A session's cost is the one Claude Code reports, when it reports one for the whole session.** Claude Code appends a `cost-state` line to the transcript when its process exits: `totalCostUSD` (the session, its sub-agents and Workflow agents included) and each model's `costUSD`, priced with the rates the running release ships. The table in `lib/pricing.ts` was off by a median 18 % per session against it (49 local sessions). That figure is now the session's cost, and each model's share of it, when the last such line covers every turn: no model call after it, none older than its `startTime` (a `--resume` keeps it; an earlier process that died without writing one does not), and `hasUnknownModelCost` false (`lib/reported-cost.ts`). The ledger spreads it over the turns in proportion to their table estimate, so a time window gets its share and the windows add up to it. Other sessions (running, killed, older Claude Code) keep the table's estimate and say so: `~` before the cost in the sessions table, "Estimated from the rate table" on the session page, and how many sessions are estimated on the Costs page. The unpriced-model warnings only count estimated sessions. Sessions carry the figure as `reported_cost`; every model's `costUSD` now holds its cost, and the costs APIs sum it rather than re-pricing tokens.

### Fixed

- From upstream: the cache-savings baseline prices cache-creation tokens at the input rate, not the cache-write rate, so "would have paid" and the savings figure are no longer inflated by the write premium.
- **Rates match Anthropic's pricing page as of 2026-10.** Sonnet 5.5 cache reads cost $0.10 / MTok (0.05× input, like Opus 5.5), not $0.20, so Sonnet 5.5 sessions were overpriced on their largest token category. Haiku 5.5 gets its own entry ($0.10 / $0.50) instead of falling back to Opus 4.8's $5 / $25, which made it about 50× too expensive. Mythos 5.1 and Mythos 5 get Fable's rates instead of the fallback.
- **Request-level pricing.** A request in fast mode (`usage.speed: "fast"`) costs 2× on Opus 5.5, Opus 5 and Opus 4.8; one with US-only inference (`usage.inference_geo: "us"`) costs 1.1×; a Haiku 5.5 request whose prompt (input, cache reads and cache writes) is over 100K tokens costs 5×. Each turn of the ledger records its terms and is priced on its own, so a session total, a time window, the agents split, the Agents tab and the usage gauge all include them. `~/.cc-lens/pricing.json` entries accept the matching `fast` and `longPrompt` fields.
- Sub-agent transcripts kept only the four token counts of a usage, dropping its 1-hour cache split, so a sub-agent's 1-hour cache writes were priced at the 5-minute rate.
- **Opus 5.5 and Sonnet 5.5 show under their own names.** The labels matched ids by substring, so `claude-opus-5-5` hit the `opus-5` rule and showed as "Opus 5" (and `claude-sonnet-5-5` as "Sonnet 5") in the replay turn cards, overview donut, cost chart and token table. Labels are now parsed from the id by `lib/model-label.ts`, shared by all four, so later releases get the right name without a code change.
- **Opus 5.5 is priced at its own $4 / $20 rate** (cache reads $0.20) instead of Opus 5's $5 / $25 through the `claude-opus-5` prefix, which overstated its cost by 25%. Sonnet 5.5 gets its own entry at the Sonnet 5 rate. The "short sessions ran on a premium model" insight now counts models from $4/MTok input, so Opus 5.5 sessions still qualify, and compares against Sonnet 5.5.
- **1-hour cache writes are priced at 2× input**, not at the 5-minute rate (1.25×). Claude Code writes its main thread to the 1-hour cache, so every interactive session was underpriced: −20 % on Fable 5.1 over 49 sessions compared with the cost Claude Code itself reports. The TTL split (`cache_creation.ephemeral_1h_input_tokens`) is now kept per turn in the ledger and per model as `cacheCreation1hInputTokens`. A `pricing.json` entry can set `cacheWrite1h`; without it, 2× `input` applies. The Pricing Reference table shows both write rates.
- **`npx cc-tap` installs no dependencies.** The package listed its 26 build dependencies as runtime ones, so an install pulled in about 104 packages next to a bundle that already contains what it runs. They are now `devDependencies` ([#32](https://github.com/theodo-group/cc-tap/issues/32)).

## 0.11.0

### Added

- **`--open <path>` on the CLI.** `npx cc-tap --open /sessions/<id>` opens the browser on that page rather than the overview, so a tool that hands cc-tap one session (a pulled Coder task, a link from a team dashboard) lands on it. The path reaches a shell (`open` / `start` / `xdg-open`), so only a plain app path is taken (`bin/open-path.js`); anything else is ignored with a warning.
- **Context tab on the session page.** The token chart leaves the bottom of the Replay tab and becomes a tab of its own, with three modes: `Tokens` (absolute), `% of max` (against the model's context window) and `Diff` (what each turn added, against the turn before it, drawn as bars from the zero line rather than as a curve; bars at one turn overlap at full width, tallest behind, so several agents stay readable). The X axis switches between turn index and wall-clock time. Both settings live in the URL as `?ctx=` and `?cx=`.
  - The chart obeys the selected time window and a drag across it selects a new one, the same as the Agents chart, with a `Reset window` button. A click opens the drawer at that moment.
  - A multi-select dropdown adds one curve per sub-agent, fetching its transcript only once picked; a second control on each row jumps the Replay to the turn that launched that agent. The orchestrator is drawn above every agent curve, thicker, and listed first.
  - Hovering draws a vertical cursor and marks the point a click would open. The curve chosen is the one nearest the pointer vertically, among those actually drawn at that x.
  - In `% of max`, an amber band shows where the session actually compacted, read from its own logs. A session that never compacted gets no band and no guessed threshold.
- Per-model context windows in `lib/context-limits.ts` — Opus and Fable 1M, Sonnet and Haiku 200k, unknown models 200k — served by the new `GET /api/context-limits` and overridable per model in `~/.cc-lens/context.json`.
- **Search in the conversation.** A loupe at the bottom of the Replay tab, and at the top of a sub-agent or orchestrator drawer, opens a find bar over the whole conversation — every turn, not only the ones on screen — searching the turn text, the thinking, the tool names and inputs, and the tool results. It counts the matching turns and steps through them with the arrows, Enter and Shift+Enter. `⌘F` opens it on the text selected in the conversation; `Esc` clears the query, then folds the bar. Folded, it searches nothing and keeps its query for the next time.
  - The query is exact text by default: as typed, in one piece. The `""` toggle turns that off, and every word is then looked for on its own, in any order, a word with no exact match matched loosely — so a typo such as `rbase` still finds `rebase` — and a quoted part must appear as that phrase. An `Aa` toggle matches the case. Both apply to the hits and to the highlight alike.
  - Every occurrence is painted in the text through the CSS highlight registry, the one under the arrows more strongly, across a line break or an inline `code` element. A thinking block, a long response, a tool call or a tool result holding the hit opens itself, and the jump lands on the matched text rather than on the top of the turn.
  - The turn list is virtualised, in the Replay and in the drawers, so only what is on screen is mounted: a jump costs the same wherever it lands. On a 9 530-turn session, opening a hit at turn 9 525 fell from 14.5 s to 114 ms, and typing from 110-285 ms a letter to 33-84 ms. The searchable text is folded once at load rather than per keystroke, a search narrows to the previous hits while the query grows, and the cards are memoised.
- **Context curve in the sub-agent drawer.** A disclosure under the agent details draws that agent's own context curve, with the same modes. A click on it scrolls the transcript below to the turn at that moment.

### Changed

- Pricing defaults refreshed for the Claude 5 generation: adds Fable 5.1 ($10/$50, cache reads $0.25/MTok instead of $1.00), Opus 5 ($5/$25) and Sonnet 5 ($2/$10). Fable 5.1 sessions were previously priced through the `claude-fable-5` prefix, so their cache-read cost drops 4x; a `~/.cc-lens/pricing.json` override keyed on `claude-fable-5` no longer covers 5.1 and needs its own `claude-fable-5-1` entry.
- The "short sessions ran on a premium model" insight now prices its Sonnet counterfactual at Sonnet 5 rates, so the reported monthly saving grows.
- Model labels across the overview donut, cost chart, token table and replay turn cards recognise Fable 5.1, Fable 5, Opus 5, Opus 4.8 and Sonnet 5 instead of showing raw ids.

### Fixed

- **Tokens, cost and message counts no longer count an API response once per content block.** Claude Code writes one transcript line per block of a response (thinking, text, each tool call), and each of those lines repeats the response's `usage`; an early line can carry an intermediate snapshot with a lower `output_tokens`. cc-tap summed them line by line, so a session's tokens, cost and "assistant messages" came out about 2.5 times too high: over 40 recent transcripts, 2,130 responses were spread over 5,213 lines. A response is now keyed by `message.id` (plus `requestId`) and counted once, at the per-field max of its lines, as ccusage and claude-devtools count it (`lib/response-usage.ts`). The fix covers the session totals, the folded sub-agents and the replay; in the replay, the usage sits on the response's last line. A line without `message.id` still stands alone.
- Context size counts what a turn wrote to the cache, not only what it read. `input + cache_read` misses the third disjoint part of a prompt, so a cold cache — after a `/login`, a resume or a model switch — read as a collapse. One session showed 2 tokens on a turn that was writing 146,337 of the same context; its biggest apparent drop fell from -150.4K to -6.5K once counted properly.
- Synthetic turns no longer read as an empty context. Claude Code writes these locally — a usage limit, a missing credit — with every count at zero, and they were plotted at 0, so a session that hit its limit looked empty until it was restarted. The rest of the codebase already skips `<synthetic>` this way.

## 0.10.0

### Added

- **Open the conversation at a clicked time.** A click on a flame-chart bar opens the conversation at the instant under the pointer: the orchestrator bar opens a drawer with the session log scrolled to the turn in progress then, and a sub-agent bar opens its transcript at the same moment. A click on a row label still opens at the top. Orchestrator entries in the match list open the drawer at the match time.
- **Workflow runs in the Agents tab.** Runs of the `Workflow` tool (multi-agent orchestration scripts) now appear in the flame chart as group rows, interleaved with plain sub-agents: a bar colored by run status, its phases drawn as alternating segments, orange ticks where an agent failed or was blocked, a pulse while it runs, and a `· N agents · M failed` suffix while collapsed. Expanding a run lists its agents by phase (`P2 · label`), with a hollow dashed bar for agents blocked before they started. Clicking a run opens a drawer with its status, attempts, agent counts, tokens, cost, a **Failures** list up front (each with the recorded reason, such as a session limit or a safety-classifier block), the phases with clickable agent chips, a link to the launching turn, and collapsible Args, Result, Logs, Journal and Script sections loaded on demand. The agent drawer shows the agent's phase, state, attempt, error, result preview, and a link back to its run; agents without a transcript show the reason instead of a conversation.
- New API route `GET /api/sessions/[id]/workflows/[runId]` backed by `lib/workflow-runs.ts`, which reads the run record (`<session>/workflows/wf_<id>.json`, with `script`, `args` and `result` size-capped) and the resume journal (`<session>/subagents/workflows/wf_<id>/journal.jsonl`).
- `lib/agent-timeline.ts` reads workflow agent transcripts from `<session>/subagents/workflows/wf_<id>/`, joins them with the run record's `workflowProgress` (label, phase, state, error, tokens, tool calls, attempt) and with the journal for agents the record does not list (an earlier attempt of a resumed run, a run still going), and synthesizes rows for agents that never got a transcript. Run status comes from the record, else from the `task-notification` of its latest task, else from transcript freshness. The timeline payload carries the new `workflows` list, and `AgentRun` gains optional `workflow_*` fields.
- Sub-agent transcripts are now located through `lib/subagent-files.ts` (flat folder plus every run folder), shared by the timeline, the tool-call search and the per-agent transcript route. Search matches carry a `workflow_id`.
- Transcript scans are cached per file by mtime and size, and read with bounded concurrency; a session with 170 workflow transcripts loads its Agents tab in about a second cold and well under 100 ms afterwards.

### Changed

- The `Workflow` (and `Agent`) tool calls count toward the agents session facet and the "Agents" tool category, so workflow-only sessions get the agents badge in the session table.
- The Replay turn list is paginated. Rendering every turn at once blocked the main thread for 3.2 s on a 2317-turn session (58k DOM nodes). It now renders 100 turns and appends 100 more as a sentinel near the end scrolls into view, with a "Show all" button; a jump to a turn expands the list up to it first. Measured after: 0.7 s of long tasks, 3.2k DOM nodes.

## 0.9.1

### Changed

- The sidebar logo and the CLI banner read CC Tap.

## 0.9.0

### Added

- **Agents tab on the session page.** A flame-style timeline of the orchestrator and every sub-agent it launched: one row per agent, bars colored by outcome (completed, failed or killed, running, unknown), orange ticks for human prompts on the orchestrator row and for `SendMessage` nudges on agent rows, nested sub-agents that expand on click, a duration column, and a clock axis that collapses idle gaps longer than 30 minutes. Clicking a row opens a details sheet (type, model, tokens, cost, prompt) with a link that jumps to the launching turn in the Replay tab. The tab only appears when the session has agent transcripts.
- New API route `GET /api/sessions/[id]/agents` backed by `lib/agent-timeline.ts`, which reads the orchestrator JSONL plus the `<session>/subagents/*.jsonl` and `.meta.json` files, and links agents to their launching `Agent` tool call, parent agent, and `task-notification` status.
- **Context-management markers.** The agents payload now carries `context_events`: compactions (from `compact_boundary` lines), `/clear` commands, and rewinds. A rewind has no marker in the log, so it is detected as a fork in the `parentUuid` chain; the discarded turns are flagged `discarded` in the replay data, shown dimmed under a "REWIND" band, and still counted in cost. The flame chart draws each event as a dashed vertical line and lists them under the chart.
- **Time window.** Drag across the flame chart, or use the window bar above the stat cards (presets for activity blocks and prompt-to-prompt ranges, plus editable from/to fields), to focus on a range. Every metric on the page follows the window: stat cards, sidebar, the Context chart, the replay list, the Agents badge and summary. The range is stored in the URL as `?from=&to=` so a link can be shared.
- **Tool call filters.** In the Agents tab, add any number of filters such as `pnpm ci-verify`. Every word must appear, case-insensitively, in the tool name and input, and a quoted part such as `"pnpm ci-verify"` must appear as that exact phrase; a per-filter toggle also searches the tool results. Each filter is a colored layer: bars at every matching call, spanning the call to its result on the orchestrator and agent rows, a count per row in the right column (collapsed parents roll up their sub-agents as `own+children`), a total in the chip, and a combined match list that jumps to the launching turn or opens the agent. Counts follow the selected window. Filters live in the URL as `?f=` and `?fr=`.
- New API route `GET /api/sessions/[id]/search?q=&scope=input|all` backed by `lib/tool-search.ts`, which scans the orchestrator and every sub-agent transcript.
- **Sub-agent conversation in the drawer.** Opening an agent from the flame chart or the match list now shows its full transcript under the details, rendered with the Replay turn cards and paged 60 turns at a time. New route `GET /api/sessions/[id]/agents/[agentId]` parses `<session>/subagents/agent-<id>.jsonl` with the replay parser.
- **Time cursor.** Moving the pointer over the Agents chart draws a vertical line at that instant with its clock time, and the hover card shows the exact time under the pointer.
- **Zoom to window.** With a window selected, the Agents chart zooms by default: only the selected range is drawn, on a linear scale, and rows outside it are hidden. A toggle switches back to the whole session with out-of-window rows dimmed. Dragging while zoomed narrows the window further.

### Fixed

- The flame chart hover card could describe a different row than the one under the cursor. Each row now owns its hover and click through a full-width band, and the card is positioned by the chart wrapper.

## 0.8.0

Fixes `npx cc-tap` being broken at 0.7.0.

### Changed

- The inspector reader (`lib/inspector-db.ts`) and the proxy writer (`proxy/server.js`) now use Node's built-in `node:sqlite` (`DatabaseSync`) instead of `better-sqlite3`. No native addon means nothing for Turbopack to externalize, no platform-specific `.node` binary to ship, and no cross-platform lockfile or CI handling.
- Dropped the `better-sqlite3` and `@types/better-sqlite3` dependencies, and removed `serverExternalPackages` from the Next config.
- Reverted the `prepare-standalone` shim-rewrite workaround added for the native addon.
- **Breaking:** requires Node.js 24 or newer (`node:sqlite` is unflagged there). `@types/node` bumped to `^24`.

### Fixed

- `npx cc-tap` failed at 0.7.0 with `Cannot find module 'better-sqlite3-<hash>'` from `/api/activity`. Turbopack externalized the native package by copying it to a hashed shim under `.next/node_modules/` and rewriting server chunks to require the hashed name; that shim resolved in a local checkout but lived outside `.next/standalone` and was never published.
- Suppressed `node:sqlite`'s load-time `ExperimentalWarning` on every spawned Next server (`bin/cli.js`) and proxy (`lib/proxy-control.ts`).

## 0.7.0

### Added

- Live tab: an **Assembled** response view that reconstructs the final message from the SSE stream (concatenated text, `tool_use` inputs built from `input_json_delta`, final `stop_reason` + merged usage), shown as pretty-printed JSON.
- **Response Assembled** download (top action strip and the Response card) — saves the reassembled message as JSON, alongside the existing raw **Response SSE** download.

### Changed

- Live tab: the raw SSE response is now pretty-printed per event (padding trimmed, `data:` JSON indented, consecutive `ping`s collapsed) and no longer wraps mid-token. An **Assembled / Raw SSE** toggle switches between the two views.

## 0.6.0

Syncs upstream [Arindam200/cc-lens v0.4.0](https://github.com/Arindam200/cc-lens/releases/tag/v0.4.0) into the cc-tap fork, on top of the existing raw-API inspector + Live Capture.

### Changed

- Adopted upstream's prebuilt standalone run-model: the CLI now boots `.next/standalone/server.js` (instant start, no install/compile on first run) instead of syncing source and running `next dev`. The inspector proxy is bundled into the standalone output (`proxy/` + native `better-sqlite3`) and still launches on demand from the dashboard.
- Sessions and costs are now priced by actual per-model usage; pricing defaults refreshed (adds Fable 5 and Opus 4.8) with `~/.cc-lens/pricing.json` overrides.
- Faster cold scans of `~/.claude`: parsed-JSONL caching by mtime, line-by-line streaming, and bounded-concurrency parsing.

### Added

- Insights page with savings detectors that attach dollar estimates: low cache hit rate, premium models on short sessions, compaction thrash, and subscription plan fit.
- Monthly budget (stored in `~/.cc-lens/config.json`) with pacing projection, plus daily spend spike detection surfaced on Insights and Costs.
- Team feature adoption view: per-member use of plan mode, agents, skills, MCP, and web, with cost per session and idle badges.
- MCP server governance inventory on the Team page, built from tool counts already present in redacted exports.
- `cc-tap digest` command that prints a formatted summary (spend, top projects or members, savings, budget pace, spike alerts) in the terminal; supports `--days` and `--team`. Slack/webhook delivery is reserved for the managed version.
- Wrapped page: a yearly shareable stats card with PNG download, containing only aggregates.
- Contributor guide for local development and PR expectations.
- Security policy for private vulnerability reporting and local data handling.
- Privacy documentation describing local files, export behavior, and network expectations.
- GitHub issue templates for bug reports and feature requests.
- GitHub Actions CI for lint and production build checks.
- Roadmap, known limitations, and compatibility documentation for open-source users.
