# Architecture

How the code is laid out and the standards it follows. Intent: [PRODUCT.md](./PRODUCT.md). Terms:
[GLOSSARY.md](./GLOSSARY.md). Setup and PR checklist: [CONTRIBUTING.md](./CONTRIBUTING.md).

Stack: Next.js 16 (App Router, `output: 'standalone'`), React 19, strict TypeScript, Tailwind 4, shadcn/ui, SWR,
Recharts, Zod, Vitest. Node.js 24+, for `node:sqlite`.

## Data flow

```text
~/.claude/ (CLAUDE_CONFIG_DIR), ~/.claude.json (or $CLAUDE_CONFIG_DIR/.claude.json)
managed settings dir; .claude/settings*.json and .mcp.json in project folders
~/.cc-lens/ (see "Files under ~/.cc-lens")
        |
lib/ server-only (node:fs, node:sqlite, child_process)
  claude-reader.ts      sessions, projects, live sessions, history, plans, tasks, memory, skills,
                        plugins, agents/commands/rules/output-styles/workflows, settings, account
  jsonl.ts              streaming JSONL reader (bad lines skipped), concurrency pool
  transcript-scan.ts    per-file scan: agent launches, notifications, usage (cached per file)
  replay-parser.ts      one session's turns, cached by replay-cache.ts (ETag, last 3)
  subagent-files.ts     sub-agent and workflow transcript paths; workflow-runs.ts: run records, journals
  agent-timeline.ts     AgentTimeline; tool-search.ts: tool-call search over a session and its agents
  config.ts             ~/.cc-lens/config.json (atomic write); team-reader.ts: newest team export per member+machine
  settings-reader.ts    settings files per scope, MCP servers, ~/.claude/ sizes, cc-tap's own settings; dir-size.ts
  inspector-db.ts       Live Capture reader; proxy-control.ts: proxy lifecycle
  demo-data.ts          CC_LENS_DEMO sample data (called from instrumentation.ts)
lib/ shared (no I/O; used by routes, pages or both)
  pricing.ts, context-limits.ts    vendored rate and context-window tables, plus server-only overrides
  session-ledger.ts, reported-cost.ts, response-usage.ts, transcript-line.ts
                        per-turn cost, Claude Code's cost-state, usage dedupe, TranscriptLine
  insights.ts, usage-windows.ts, usage-alerts.ts, wrapped.ts, rank-reveal.ts
                        Insights, 5h/7d usage windows, alert thresholds, Wrapped data and rank animation
  context-series.ts, time-window.ts, time-scale.ts, windowed-replay.ts, workflow-agents.ts   session page
  replay-search.ts, search-query.ts, tool-categories.ts, model-label.ts, decode.ts, sse.ts, redact.ts, utils.ts
                        replay search, term matching, labels, formatting, SSE parsing, Team allowlist, cn()
  effective-settings.ts, transcript-retention.ts
                        settings merged across scopes and summarised; when cleanupPeriodDays deletes sessions
  request-guard.ts, mask-secrets.ts
                        Host/Origin check behind proxy.ts; credential masking for /api/settings
  tool-display.ts       the text a replay card shows for a tool call and its result, which the search indexes
  nav-pages.ts          sidebar groups, which pages show by default, and the split between sidebar and More
lib/ browser-side (imported only by client code)
  base-path.ts (apiFetch), tool-filters.ts ('use client' SWR hook, f/fr params), replay-highlight.ts
  (CSS Highlight API), turn-at-time.ts (find and flash a turn), wait-for-element.ts,
  story-clock.ts (Wrapped story timing), wrapped-storage.ts, sidebar-storage.ts (localStorage)
        |
app/api/**/route.ts     route handlers (dynamic = 'force-dynamic'); response types mostly in
                        types/claude.ts, some still next to their route or reader
        |
app/**/page.tsx         client pages (app/page.tsx and app/live/page.tsx are server shells around
                        a client child): useSWR(path, fetcher), fetcher calls apiFetch(path)
components/**           panels and charts; SWR refreshInterval polls (often 5 s or 30 s)
```

- `pricing.ts` also runs in the browser with only the vendored table, so pages show costs the server priced:
  `SessionWithFacet` carries `estimated_cost`, `agents_cost` and `cache_savings` (`sessionPrices()`), and
  `/api/costs` carries the merged rate table as `rates`.
- `proxy.ts` (Next's request hook, unrelated to `proxy/`) runs `lib/request-guard.ts` on every request: a Host other
  than `localhost`, an IP literal, the machine's name or `CC_LENS_ALLOWED_HOSTS` gets a 403 (DNS rebinding), and so
  does a write whose `Origin` is another site. `/api/team/push` is exempt; it checks its own token.
- Routes that touch files themselves: `projects`, `projects/[slug]`, `tools` (scan JSONL), `sessions/[id]/workflows/[runId]`
  (workflow scripts). Server-side writes: `PATCH /api/memory`, `PUT /api/config`, `POST /api/team/push`, and
  `POST /api/proxy/start|stop` (the proxy and `proxy.json`).
- `apiFetch` (`lib/base-path.ts`) adds the `CC_TAP_BASE_PATH` prefix (baked in at build time through `next.config.ts`
  `env`), which Next leaves off `fetch`. `app/api/live` lists running Claude Code processes; it is not Live Capture.

## Files under ~/.cc-lens

| Path | Written by | Read by |
| --- | --- | --- |
| `config.json` (`.tmp` while writing) | `lib/config.ts` (`PUT /api/config`) | `lib/config.ts` |
| `pricing.json`, `context.json` | the user | `lib/pricing.ts`, `lib/context-limits.ts` (server only) |
| `team/*.json` | `POST /api/team/push` on a hub | `lib/team-reader.ts` |
| `inspector.db` (+ `-wal`, `-shm`) | `proxy/server.js` | `lib/inspector-db.ts` (read-only) |
| `payloads/<session>/<request>.req.json.gz`, `.res.gz` | `proxy/server.js` (`unknown/` without a session; retention deletes) | `lib/inspector-db.ts` |
| `proxy.json` | `lib/proxy-control.ts` (pid, port, start time) | `lib/proxy-control.ts` |
| `proxy/server.js` | nothing | `lib/proxy-control.ts`, fallback when `./proxy/server.js` is missing |
| `demo/.claude/` | `cc-tap --demo` (wiped and regenerated each launch) | the dashboard, as `CLAUDE_CONFIG_DIR` |

## Environment variables

| Variable | Read by | Default / note |
| --- | --- | --- |
| `CLAUDE_CONFIG_DIR` | `lib/claude-reader.ts`, `bin/cli.js`, `lib/demo-data.ts` | `~/.claude` |
| `CC_LENS_CONFIG_DIR`, `CC_LENS_TEAM_DIR` | `lib/state-dir.ts`, `pricing.ts`, `context-limits.ts`, `team-reader.ts`, `proxy/server.js`, `bin/demo-dirs.js` | `~/.cc-lens`, `<config dir>/team`. Moves every file in the table above |
| `CC_LENS_TEAM_TOKEN`, `CC_LENS_TEAM_INSECURE_LOCAL` | hub: `app/api/team/push`; member: `cc-tap push` (or `--token`) | push refused without a token unless insecure-local is `1`/`true` |
| `CC_LENS_HOST`, `PORT` | `bin/bind-host.js`, `bin/cli.js` | `127.0.0.1`; 3000, or the next free port |
| `CC_TAP_BIND_HOST` | set by `bin/cli.js` for its server; read by `lib/settings-reader.ts` (Settings page) | unset when run from source |
| `CC_LENS_ALLOWED_HOSTS` | `proxy.ts` (`lib/request-guard.ts`) | empty: only `localhost`, IP literals and the machine's name answer; comma-separated extra hostnames, or `*` (set by `vercel.json`) |
| `CC_LENS_DEMO` | `bin/cli.js`, `lib/demo-data.ts`, `app/layout.tsx` (banner); set by `vercel.json` | off |
| `CC_TAP_BASE_PATH` | `next.config.ts`, `lib/base-path.ts` | empty; build time only |
| `CC_LENS_PROXY_PORT`, `CC_LENS_UPSTREAM` | `proxy/server.js` | 8089 (overwritten by `proxy-control.ts`); `https://api.anthropic.com` |
| `CC_LENS_RETENTION_DAYS`, `CC_LENS_RETENTION_BYTES` | `proxy/server.js` | 30; 1 GiB |
| `NEXT_PUBLIC_SITE_URL`, `SMOKE_PORT` | `app/layout.tsx` (Open Graph), `scripts/smoke-test.mjs` | the GitHub repo URL; 4319 |

## Live Capture

`proxy/server.js` is a plain Node server bound to `127.0.0.1` (hard-coded, no host override).
`lib/proxy-control.ts` starts and stops it (`app/api/proxy/{start,stop,status}`) on the first free port from 8089,
passed as `CC_LENS_PROXY_PORT`; it runs detached and outlives the dashboard until stopped. It forwards each request
to `CC_LENS_UPSTREAM`, streams the response back, and records it: one row in `inspector.db` (schema
`proxy/schema.sql`) with session id, account uuid and device id from the request's `metadata.user_id` and the
Claude Code version from the billing header, and gzipped bodies in `payloads/`. Retention runs in the proxy at most
once a minute: rows and payload files older than `CC_LENS_RETENTION_DAYS`, then whole sessions, oldest first, past
`CC_LENS_RETENTION_BYTES`.

`lib/inspector-db.ts` opens the database read-only and gunzips bodies from `payloads/` for `app/api/captures`,
`app/api/captures/[reqId]` and `app/api/sessions/[id]/captures`. The schema has a JS writer (`proxy/server.js`,
`proxy/schema.sql`) and a TS reader (`lib/inspector-db.ts`, row type `CaptureRow` in `types/inspector.ts`); change
all three together. `proxy/migrate.js` runs on proxy start: `APPEND_ONLY_MIGRATIONS[v]` takes a database at `PRAGMA user_version`
v to v + 1, in a transaction. Step 0 is `schema.sql`. Add a column by appending an `ALTER TABLE` step; never edit a
shipped one.

## Distribution

- `npm run build:dist` runs `next build`, then `bin/prepare-standalone.js` copies `.next/static`, `public/` and
  `proxy/` into `.next/standalone/`.
- `bin/cli.js` (the `cc-tap` binary) runs `.next/standalone/server.js` as a child on `127.0.0.1` unless
  `--host`/`CC_LENS_HOST` (`bin/bind-host.js`), port 3000 or the next free one (`--port`/`PORT`). `cc-tap wrapped`
  opens on `/wrapped`; `--open <path>` on any same-origin path `bin/open-path.js` accepts. `push` and `digest`
  start a silent server on `127.0.0.1` (port from 49500) and call its API (`/api/export/team`, `/api/digest`).
- `--demo` runs `bin/generate-sample.js` into `~/.cc-lens/demo/.claude/` and sets `CLAUDE_CONFIG_DIR` and
  `CC_LENS_DEMO`. Outside the CLI, `CC_LENS_DEMO=1` (set by `vercel.json` for the hosted demo) makes
  `instrumentation.ts` call `setupDemoData` (`lib/demo-data.ts`), which generates the same data into
  `$TMPDIR/cc-lens-demo/.claude/` once and points `CLAUDE_CONFIG_DIR` at it, unless that is already set. Demo mode
  replaces only `~/.claude/`: the real `~/.cc-lens/` (captures, team dir, config) is still read.
- `bin/` and `proxy/` are plain CommonJS shipped outside the TypeScript build, so they cannot import `lib/` or
  `types/`. The reverse works: `lib/demo-data.ts` imports `bin/generate-sample.js`; `lib/__tests__/` tests
  `bin/bind-host.js`, `generate-sample.js`, `open-path.js`, `read-base-path.js`.
- CI also packs the tarball and runs `scripts/smoke-test.mjs` on it; see [RELEASING.md](./RELEASING.md).

## Team mode

`app/api/export/team` builds a `TeamExportPayload` through `redactSessions` (`lib/redact.ts`), an allowlist: a
field not copied there is never in a team export. `app/api/team/push` requires `CC_LENS_TEAM_TOKEN` (fails closed
unless `CC_LENS_TEAM_INSECURE_LOCAL`), redacts again, and writes one file per member and machine,
`<member>[--<machine>].json`, into `teamDir()`. `lib/team-reader.ts` keeps the newest per member and machine and
aggregates them for `app/api/team` and `app/api/digest?scope=team`.

## Directories

| Path | Holds |
| --- | --- |
| `app/` | Pages, one folder per route (Overview is `app/page.tsx` + `app/overview-client.tsx`); 18 of 20 are client components. What each shows: [README](../README.md#what-you-can-see) |
| `app/api/` | Route handlers: the only path from `~/.claude/` and `~/.cc-lens/` data to the client (the root layout also passes the `CC_LENS_DEMO` flag as a prop) |
| `components/` | Feature components by area (`sessions/`, `overview/`, `costs/`, `layout/`...); app shell at the top level (`global-search`, `keyboard-nav-provider`, `theme-provider`) |
| `components/ui/` | shadcn/ui primitives (`components.json`) and a few shared widgets |
| `lib/` | Server readers, shared logic and a few browser-side helpers; see Data flow |
| `lib/__tests__/` | All Vitest tests, including ones for `bin/` helpers and `app/api/team/push` (`npm test` runs `lib/**/*.test.ts`) |
| `types/` | Shared types: `claude.ts` (domain and API JSON), `inspector.ts` (captures) |
| `proxy/`, `bin/` | Capture proxy; CLI, sample generator, packaging. Plain Node |
| `public/` | Files served as written: README and Open Graph images, and `search-highlight.css`, the `::highlight()` rules of the replay and drawer search, which Lightning CSS cannot parse in `app/globals.css` |
| `scripts/` | `smoke-test.mjs`: installs a packed tarball and checks it serves |
| `instrumentation.ts`, `next.config.ts`, `vercel.json` | Demo-data hook; basePath and standalone output; the hosted demo's env |

## Boundaries

Serialized names outlive a build. Rename the TypeScript symbol, map at the boundary, keep the name:

- Team export and push payloads (`TeamExportPayload`, `SessionMeta` fields), read by other machines and other
  cc-tap versions; the general `.cclens.json` export (`ExportPayload`), read back by import.
- Files on disk: every file in the `~/.cc-lens` table above (`config.json` is `CcLensConfig`), including the
  `inspector.db` schema and the `payloads/` layout it points into; export names `.cclens.json`, `.cclens-team.json`.
- Session bundles, read by other machines and other cc-tap versions: the `manifest.json` fields (`BundleManifest`),
  the `session/` layout and its allowlist (`bin/bundle-paths.js`). A change older readers cannot take raises
  `BUNDLE_VERSION`; version 1 (`.cctap`, one gzipped JSON file) stays readable.
- API routes, query params and JSON fields read from outside our own pages: `bin/cli.js` calls `/api/export/team`
  and `/api/digest?days&scope`, other machines call a hub's `/api/team/push`. A route or field only our pages read
  can be renamed together with those pages in the same PR.
- localStorage keys (`theme`, `cc-sidebar-collapsed`, `cc-tap:sidebar-pages`, `cc-tap:sessions-view`, `cclens_usage_alerts_enabled`, `cclens_usage_alerts_fired`,
  and from `wrappedKeys`: `cc-tap:wrapped-seen:<year>`, `cc-tap:wrapped-promo-dismissed:<year>`,
  `cc-tap:wrapped-name`, `cc-tap:wrapped-muted`) and page query params, which links and `--open` carry:
  `/sessions?from&to&mode`, `/sessions/[id]?from&to&ctx&cx&f&fr` (`f`/`fr` repeat).
- Claude Code's field names (`TranscriptLine`, `lib/transcript-line.ts`) are not ours to rename.

## Code standards

New code follows these; each cited file is an example that does. Exceptions are named so they get fixed, not copied.

- Pure logic in `lib/` with a Vitest test: `lib/time-window.ts`, `lib/__tests__/time-window.test.ts`. Untested:
  `tool-categories`, `tool-filters`, `usage-windows`, `config` validation; route logic in `digest`, `insights`, `tools`.
- Shared and API types in `types/`; JSONL lines typed as `TranscriptLine`; no `any` (`no-explicit-any`). Exceptions:
  `UsageResponse` in `app/usage/page.tsx` (imported by `lib/usage-alerts.ts`), `InsightsResponse` in its route,
  `ProxyStatus` declared three times; `lib/claude-reader.ts` parses lines as `Record<string, unknown>`.
- URL state read with `useSearchParams` inside `Suspense`, written on user action, never in a mount effect:
  `app/sessions/page.tsx`. The session page and its Context and Agents tabs write with `history.replaceState`.
- Browser storage read with `useSyncExternalStore`: `components/theme-provider.tsx`, `components/usage/usage-alerts.tsx`.
  Not yet: `components/layout/sidebar-context.tsx` and `components/wrapped/share-panel.tsx` read in an effect.
- Recharts props typed with Recharts' types: `TooltipContentProps` in `components/overview/peak-hours-chart.tsx`.
  Tooltip `formatter` callbacks are still hand-typed in seven files (e.g. `components/tools/tool-ranking-chart.tsx`).
- `apiFetch`, not bare `fetch`, in `app/` (outside `app/api/`), `components/`, `lib/`; enforced in `eslint.config.mjs`.
- One named constant per magic value, defined once: `RUNNING_WINDOW_MS` in `lib/agent-timeline.ts`. To fold in:
  `FIVE_HOURS_MS` (3 definitions), inline `86_400_000`, the `~/.cc-lens` root (8 places), `fetcher` (30 copies).
- React Compiler lint rules (`react-hooks/purity`, `react-hooks/set-state-in-effect`) are fixed, not suppressed;
  a `setTimeout(…, 0)` around a setState in an effect is a workaround, not a fix (`sidebar-context.tsx`,
  `share-panel.tsx`, `wrapped/promo.tsx`, `app/wrapped/page.tsx` still do it).
- Comments only in the cases in [CONTRIBUTING.md](./CONTRIBUTING.md#comments): in practice a short gotcha forced by
  something we cannot change. A few still explain our own code (`app/api/export/team/route.ts`, `lib/context-series.ts`).

## Checks

```bash
npx tsc --noEmit -p .        # types
npm run lint                 # eslint
npm test                     # vitest run
npm run build                # next build
CC_LENS_DEMO=1 npm run dev   # the UI on generated sample data
```

`next build` and `next dev` both write `.next/` (dev under `.next/dev/`).
