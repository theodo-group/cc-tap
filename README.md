![cc-tap CLI](./public/cc-tap.png)

# cc-tap

**See what Claude Code is doing.** Trace a failed agent back to the command it ran,
find out what filled the context window, and see what each turn cost.

cc-tap reads your session history locally. No account or telemetry.

```bash
npx cc-tap
```

**[Watch the 60-second demo][launch-video]** · [Try it locally](#interactive-demo) · [Quick start](#quick-start) · [npm](https://www.npmjs.com/package/cc-tap) · [Privacy](./docs/PRIVACY.md)

[![Watch the 60-second cc-tap demo on YouTube. The preview shows how to find a failed workflow on the agent timeline.](./docs/cc-tap-preview.gif)][launch-video]

[launch-video]: https://youtu.be/tvuBDK1PW9c

## Quick Start

Run `npx cc-tap` with **Node.js 24+** and npm. The CLI starts a prebuilt dashboard
on a free local port and opens it in your browser. It reads Claude Code history
from `~/.claude/` or a [custom profile](#multiple-claude-profiles).

### Interactive demo

Explore a fictional session without using your own Claude Code history.

```bash
npx cc-tap --demo --open /sessions
```

1. In **Sessions**, open a session with several turns.
2. On the session's **Context** tab, click a peak in the orchestrator curve and choose **Open in Replay**.
3. On the **Replay** tab, open a tool call to see its full input, then read the result in the next turn.

Run `npx cc-tap --demo` to start on **Overview** instead. The demo stores its
sample history in `~/.cc-lens/demo/.claude/`. cc-tap keeps the
[original cc-lens directory name](./docs/GLOSSARY.md#product) for compatibility.

## Start With a Question

| Question | Where to look |
| --- | --- |
| Why did the session fail? | Open [Sessions](#sessions) and select a **Diagnosis** finding to jump to the turn or agent. |
| Which agent ran that command? | Select a run on the [Agents timeline](#agents-workflows--context) and search its conversation. |
| Where did my tokens go? | Compare agents on the session's **Context** tab, then check [Costs](#costs) for cache savings and model usage. |
| What did Claude Code send to the API? | Start [Live Capture](#live-capture) before launching Claude Code with the provided command. Inspect the request in **Live**. |
| How can a teammate replay this session? | [Share a session](#share-a-session) as a redacted ZIP. Review it first because prompts, code and tool output stay readable. |

## Versions and Releases

This README describes the current source branch. The npm package and GitHub
releases may contain different sets of changes. Check `npx cc-tap --version`
when reporting a problem, and consult the [changelog](./docs/CHANGELOG.md) to see
what each version contains. To try changes newer than your version, [run from source](#run-from-source).

## What You Can See

### Overview

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./public/dashboard-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="./public/dashboard-white.png" />
  <img alt="Dashboard overview" src="./public/dashboard-dark.png" />
</picture>

- Sessions, messages, token usage, estimated cost, and local storage.
- Trend cards with sparklines.
- Date presets for 7, 30, and 90 days, plus a custom date range picker.
- Usage over time, model distribution, peak hours, project activity, token breakdown, and recent sessions.

### Projects

![Projects](./public/projects.png)

- Searchable, sortable project grid.
- Per-project cards with sessions, duration, estimated cost, languages, git branches, MCP/agent badges, and top tools.
- Project detail pages with sessions, cost over time, language distribution, branch activity, and tool usage.

### Sessions

![Session replay and chat](./public/session-chat.png)

- Searchable session table with badges for compaction, agents, MCP, web search/fetch, and extended thinking.
- Full session replay reconstructed from JSONL.
- Assistant responses rendered as GitHub-flavored Markdown.
- Tool calls and tool results shown inline.
- File read/write/update tool results parsed into readable cards.
- Per-turn model, duration, token breakdown, and estimated cost.
- Compaction events shown alongside the context-size chart.
- A **Diagnosis** list above the tabs names what explains the session: failed agents, runs of failed tool calls, turns where the prompt cache broke and what that cost, the most expensive turns, and the tool results that filled the context. Each finding opens its turn, agent run or workflow run, and after a jump to a turn a **Back to Diagnosis** button returns to the list. It follows the selected time window.
- Search across the whole conversation, including thinking and tool inputs/results, in the Replay and agent drawers.
- Virtualised turn lists and a parsed replay cache for long sessions.
- **Share** downloads the session as one redacted zip that a colleague opens with `npx cc-tap --open <bundle>`. A README inside tells them how. See [Share a session](#share-a-session).

### Agents, Workflows & Context

- **Agents**: a flame-style timeline of the orchestrator, nested sub-agents, and Workflow runs, with status, failures, tokens, and cost.
- Open agent conversations and workflow details, or jump to the turn that launched an agent.
- Select a time window and filter tool calls to investigate a particular part of a run.
- **Context**: compare the orchestrator and selected agents in tokens or percentage of the model's context limit, by turn or wall-clock time.
- Click a timeline or context chart to open the conversation at that moment.

### Live Capture

![Live Capture page](./public/live-capture.png)

- Click **Live Capture** in the top bar → **Start**, then run `ENABLE_TOOL_SEARCH=true ANTHROPIC_BASE_URL=http://localhost:<port> claude` in a new terminal — the snippet (with the right port) is copyable from the popover.
- The **Live** page shows requests routed through the proxy with a side-by-side anatomy view: system prompt with cache breakpoints, tool schemas, message history, raw SSE response and an assembled response view.
- Captures are correlated to JSONL sessions automatically and also surface under a **Raw API** tab on each session page; data is gzipped to `~/.cc-lens/payloads/` with a SQLite index.

**Capture caveat:** pointing Claude Code at a custom `ANTHROPIC_BASE_URL` can change
its behavior. `ENABLE_TOOL_SEARCH=true` preserves tool search, but does not guarantee
that the captured request is identical to a normal session. See
[Known limitations](./docs/LIMITATIONS.md#live-capture).

Raw captures can contain private prompts, source code, tool results, and thinking.
They are compressed, not anonymized or encrypted. See [Privacy](./docs/PRIVACY.md#live-capture)
for storage and retention defaults.

### Costs

![Costs](./public/costs.png)

- Total estimated cost, cache savings, and estimated cost without cache.
- Cost over time and cost by project.
- Per-model token and cost breakdown.
- Cache efficiency panel.
- Pricing reference from `lib/pricing.ts`.
- Session costs use Claude Code's reported total when it covers the session; otherwise they are estimated and marked accordingly. See [Costs and pricing](#costs-and-pricing).

### Insights & Usage

- **Insights**: cache-efficiency and model-choice suggestions, budget pacing, and spend-spike detection.
- Usage headroom for the 5-hour and 7-day windows.
- **Wrapped**: your Claude Code year as a story with sound that reveals one number at a time, names your archetype, makes you hold a button to reveal your mastery rank, and ends on a share card (PNG download, copy image, post). Open it directly with `npx cc-tap wrapped`.

### Tools & Features
![Tools & features](./public/tools.png)

- Tool ranking across all sessions.
- Tool categories for file I/O, shell, agents, web, planning, todos, skills, MCP, and other calls.
- MCP server usage details.
- Feature adoption across sessions.
- Tool error analysis.
- Claude Code version history.
- Git branch analytics.

### Activity

![Activity calendar](./public/activity.png)

- GitHub-style activity calendar.
- Current streak, longest streak, active days, and most active day.
- Usage over time, peak hours, and day-of-week patterns.
- Activity can be derived from session JSONL when the stats cache is incomplete.

### Local Claude Code Files

- **History**: Search and page through `~/.claude/history.jsonl`.
- **Todos**: Browse todos from `~/.claude/todos/` with search and status filters.
- **Plans**: Read saved plans from `~/.claude/plans/` with inline Markdown rendering.
- **Memory**: Browse and edit memory files across projects, with type filters and stale detection.
- **Settings**: See when Claude Code will delete your sessions (`cleanupPeriodDays`), the settings in effect for any project with the file each one comes from, what takes space in `~/.claude/`, and cc-tap's own configuration: folders, bind address, price and context overrides, Live Capture retention and the team folder.
- **Workspace**: Skills, plugins, agents, commands, rules, hooks, and MCP servers for you and each project.

### Export & Import

![Export](./public/export.png)

- Export a portable `.cclens.json` file containing stats, session metadata, facets, and recent command history.
- Preview export counts before downloading.
- Optionally filter exports by session start date.
- Drop an export file to preview an additive merge from another machine.

Import is intentionally preview-only right now. It shows which sessions are new or already present, but it does not write merged data back into `~/.claude/`, to avoid corrupting live Claude Code files.

The separate **Team export** produces a redacted metrics file for aggregation
across people and machines. It excludes prompts by default; the opt-in `titles`
level includes first prompts. General `.cclens.json` exports are private and are
not covered by that redaction. See [Team mode](./docs/TEAM.md).

## Navigation

![Global search (Command K)](./public/command-k.png)

- Global search: `Cmd+K`, `Ctrl+K`, or `/`.
- Session list keyboard navigation: `j` / `k` to move, `Enter` to open, `Esc` to clear.
- Page shortcuts: `g` plus a page key, for example `g s` for sessions, `g p` for projects, `g c` for costs.
- Responsive layout with desktop sidebar, collapsible navigation, mobile bottom nav, and mobile menu.
- The logo opens Overview. The sidebar has four groups. Sessions holds the session tools, Stats the dashboards, Claude Code the files it keeps on disk, and Share the team view, export and settings.
- The sidebar shows eight pages by default and keeps the rest under More. Hover a page and click its pin to move it between the sidebar and More. Wrapped shows by default from December to mid-January. Settings sits in the sidebar footer, and every page stays in global search.
- Light and dark themes.

## Multiple Claude Profiles

By default, `cc-tap` reads `~/.claude/`. To point it at another Claude Code config directory, set `CLAUDE_CONFIG_DIR`:

```bash
# Default profile
npx cc-tap

# Work profile
CLAUDE_CONFIG_DIR=~/.claude-work npx cc-tap
```

On Windows PowerShell:

```powershell
$env:CLAUDE_CONFIG_DIR="C:\Users\you\.claude-work"; npx cc-tap
```

The active config directory is shown in the CLI banner on launch.

## CLI Options

```bash
npx cc-tap [options]
```

| Option | Default | Description |
| --- | --- | --- |
| `--demo` | Off | Generate fictional session history and use it instead of your real Claude Code history. |
| `--open <path>` | `/` | Open a particular app page, for example `/sessions/<session-id>`. |
| `--open <bundle>` | | Open a session bundle a colleague shared: the `.zip`, the folder it unpacks to, or an older `.cctap` file. Only that session is shown. |
| `--host <host>` | `127.0.0.1` | Address to bind. Loopback only by default. Set `0.0.0.0` to expose the dashboard on your LAN. Also settable with the `CC_LENS_HOST` env var. |
| `--port <port>` | `3000` | Port to listen on. Auto-increments if the port is taken. Also settable with the `PORT` env var. |
| `--help`, `-h` | | Print usage and exit. |
| `--version`, `-v` | | Print the version and exit. |

The dashboard serves your private Claude Code history, so it binds to loopback (`127.0.0.1`) by default. `cc-tap` does not read the shell's `HOSTNAME` variable, so it works the same on WSL, containers, and CI. Override the host only if you understand the exposure.

To block DNS rebinding, the server answers only requests addressed to `localhost`, an IP address, or this machine's own name (`my-mac` or `my-mac.local`), and refuses writes from other origins. To reach it under another name, such as a DNS name on your LAN or a reverse proxy's domain, list it in `CC_LENS_ALLOWED_HOSTS` (comma-separated, or `*` for any). `/settings` masks `env` and `headers` values and any credential-named field.

```bash
# Bind to a fixed port
npx cc-tap --port 4000

# Expose on the local network (opt-in)
npx cc-tap --host 0.0.0.0

# ...and reach it as http://hub.internal:3000
CC_LENS_ALLOWED_HOSTS=hub.internal npx cc-tap --host 0.0.0.0
```

cc-tap keeps its own files (`pricing.json`, `context.json`, `config.json`, `team/`, Live Capture's `inspector.db` and `payloads/`, and the `--demo` dataset) in `~/.cc-lens/`. Set `CC_LENS_CONFIG_DIR` to keep them elsewhere.

There are also `cc-tap push` and `cc-tap digest` subcommands for team mode; see [Team mode](./docs/TEAM.md).

## Open a Given Page

`--open <path>` makes the browser land on that page instead of the overview, for example one session:

```bash
CLAUDE_CONFIG_DIR=~/pulled-task/claude npx cc-tap --open /sessions/<session-id>
```

Only a plain app path is accepted (a leading `/`, letters, digits, `/ _ - . ~`, and an optional query). Anything else is ignored with a warning, and the overview opens.

## Share a Session

![Share a session](./public/share-session.png)

To show a colleague one session without sharing your screen, open the session and click **Share**. cc-tap downloads a single zip, a session bundle. Your colleague runs:

```bash
npx cc-tap --open ./cc-tap-session-my-project-5f1c7e2a.zip
```

The zip explains itself to whoever receives it. It holds one folder:

```text
cc-tap-session-my-project-5f1c7e2a/
  README.txt      what this is and how to open it
  manifest.json   which session, when it was exported, what was masked
  session/        the redacted transcripts, as plain JSON Lines files
```

`--open` takes the zip or the folder it unpacks to, so it does not matter whether the browser or a double-click has already unpacked it. You can read `session/` yourself before sending it, to see exactly what leaves your machine. A `.cctap` file from an earlier cc-tap still opens.

Their cc-tap opens on that session with its replay, agents, context and costs. It shows only the bundle: their own `~/.claude/` is not read, and the unpacked copy is deleted when cc-tap stops. Nothing is uploaded; you send the file yourself.

The bundle holds the session's transcript and those of its sub-agents and Workflow runs. Raw API captures are left out. Before the file is written:

- API keys, tokens and private keys are masked when they match a known format. So is any value assigned to a name such as `API_KEY`, `token` or `password`.
- E-mail addresses are masked.
- Your home directory becomes `/Users/user` (or `/home/user`), and your login is replaced wherever else it appears.
- Images and other attachments are removed.

Prompts, code, file contents and command output stay readable, because that is what your colleague needs to see. The masking is pattern matching: a secret with no recognisable shape is not caught. Send a bundle only to someone who may see the project. See [Privacy](./docs/PRIVACY.md#exports-and-team-sharing).

## Run From Source

### Prerequisites

- Node.js 24+ (the dashboard uses the built-in `node:sqlite` module)
- Claude Code with local data in `~/.claude/`

### Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000), or the port shown in your terminal.

### Production Build

```bash
npm run build
npm start
```

For the packaged standalone bundle used by the CLI:

```bash
npm run build:dist
```

### Serve Under a Path Prefix

To put cc-tap behind a proxy at a sub-path, build it for that prefix with `CC_TAP_BASE_PATH`:

```bash
CC_TAP_BASE_PATH=/relay/cc-tap npm run build:dist
node bin/cli.js   # serves and opens http://127.0.0.1:3000/relay/cc-tap
```

If the proxy forwards a `Host` or `Origin` other than `localhost` or an IP, add its hostname to `CC_LENS_ALLOWED_HOSTS`.

Pages, assets and API calls all live under the prefix, and outside it only `/` answers, with a redirect to the prefix, so the proxy forwards the path as-is rather than stripping it. The prefix is baked in at build time: the published npm package is built for the root, and a prefixed one is built from source.

If the server stops, a reverse proxy can return `410 Gone` with `Cache-Control: no-store` on `GET /api/proxy/status` under that prefix. An open dashboard then stops polling and shows **cc-tap disconnected**. Once the server is back, click **Reload page** to reconnect. A 410 for an individual resource leaves the rest of the dashboard connected.

### Checks

```bash
npm run lint
npm test
```

## Project Docs

cc-tap is a Theodo Group fork of [Arindam200/cc-lens](https://github.com/Arindam200/cc-lens).
The fork adds Live Capture, agent and workflow timelines, context analysis, and searchable session replays.

- [Roadmap](./docs/ROADMAP.md): planned improvements and non-goals.
- [Known limitations](./docs/LIMITATIONS.md): accuracy, compatibility, and runtime caveats.
- [Compatibility](./docs/COMPATIBILITY.md): supported local files and reporting guidance.
- [Contributing](./docs/CONTRIBUTING.md): local setup, PR expectations, and manual test notes.
- [Team mode](./docs/TEAM.md): shared-folder team analytics, push hub setup, and terminal team digests.
- [Privacy](./docs/PRIVACY.md): what data is read, exported, or edited.
- [Security](./docs/SECURITY.md): private vulnerability reporting and review checklist.

## Data Sources

`cc-tap` reads local Claude Code files directly:

- `~/.claude/projects/<slug>/*.jsonl`: session JSONL and replay data
- `~/.claude/projects/<slug>/<session>/subagents/`: sub-agent transcripts, including `workflows/wf_*/` for Workflow runs
- `~/.claude/projects/<slug>/<session>/workflows/`: Workflow run records and persisted scripts
- `~/.claude/stats-cache.json`: aggregate stats when available
- `~/.claude/usage-data/session-meta/`: session metadata fallback
- `~/.claude/history.jsonl`: command history
- `~/.claude/todos/`: todo files
- `~/.claude/plans/`: saved plan files
- `~/.claude/projects/*/memory/`: project memory files
- `~/.claude/settings.json`: settings, skills, plugins, and hooks
- `~/.claude.json`: account plan, and MCP servers for you and per project
- In each project folder Claude Code has run in: `.claude/settings.json`, `.claude/settings.local.json` (Settings page, for the project you pick) and `.mcp.json` (Workspace page)
- The managed settings folder (`/Library/Application Support/ClaudeCode/`, `/etc/claude-code/` or `C:\Program Files\ClaudeCode\`): `managed-settings.json` and `managed-settings.d/`

Dashboard data refreshes every 5 seconds while the app is open.

## Costs and Pricing

When Claude Code writes a complete, usable `cost-state` record, `cc-tap` uses its
reported session total, including sub-agents. Otherwise it estimates from recorded
token usage and `lib/pricing.ts`. Estimated sessions show `~` in the sessions table
and an estimate label on the session page. These figures are usage diagnostics,
not invoice totals or subscription charges. See [Known limitations](./docs/LIMITATIONS.md#data-accuracy).

To override or add rates without editing source, create `~/.cc-lens/pricing.json`. Entries are merged over the defaults, so you can override a single model or add new ones. Values are in dollars per million tokens:

```json
{
  "claude-opus-4-8": { "input": 5.0, "output": 25.0, "cacheWrite": 6.25, "cacheRead": 0.5 }
}
```

Optional fields include `cacheWrite1h`, `fast`, and `longPrompt` for request-level
pricing. Overrides are loaded once per process; restart cc-tap after editing the
file. Overrides affect table estimates, not a session's accepted reported total.
Unknown models are flagged when they borrow another model's rates.

The CLI name is `cc-tap`. Existing `~/.cc-lens/` paths, `CC_LENS_*` environment
variables, and `.cclens.json` formats retain their names for compatibility.
