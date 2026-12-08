# Architecture

How the code is laid out and the standards it follows. Intent: [PRODUCT.md](./PRODUCT.md).
Terms: [GLOSSARY.md](./GLOSSARY.md). Setup and PR checklist: [CONTRIBUTING.md](./CONTRIBUTING.md).

Stack: Next.js 16 (App Router, `output: 'standalone'`), React 19, strict TypeScript,
Tailwind 4, shadcn/ui, SWR, Recharts, Vitest. Node.js 24+, for `node:sqlite`.

## Data flow

```text
~/.claude/ (CLAUDE_CONFIG_DIR)     ~/.cc-lens/ (config.json, pricing.json, context.json, team/, inspector.db)
        |
lib/ readers (server only)
  claude-reader.ts      sessions, projects, history, plans, memory, settings
  transcript-scan.ts    per-file scan: agent launches, notifications, usage (cached per file)
  replay-parser.ts      one session's turns, cached by replay-cache.ts (ETag, last 3)
  subagent-files.ts     sub-agent and workflow transcript paths; workflow-runs.ts: run records
  agent-timeline.ts     AgentTimeline; session-ledger.ts, pricing.ts, reported-cost.ts: cost
        |
app/api/**/route.ts     route handlers (dynamic = 'force-dynamic'), JSON typed by types/
        |
app/**/page.tsx         'use client' pages: useSWR(path, fetcher), fetcher calls apiFetch(path)
components/**           panels and charts; SWR refreshInterval polls (often 5 s)
```

`apiFetch` (`lib/base-path.ts`) adds the `CC_TAP_BASE_PATH` prefix, which Next leaves off `fetch`.

## Live Capture

`proxy/server.js` is a plain Node server on `127.0.0.1` (`CC_LENS_PROXY_PORT`, from
8089). It forwards each request to `CC_LENS_UPSTREAM` (default
`https://api.anthropic.com`), streams the response back, and records it: one row in
`~/.cc-lens/inspector.db` (schema `proxy/schema.sql`), gzipped bodies in
`~/.cc-lens/payloads/`, session id from the request's `metadata.user_id`, retention
enforced in the proxy. `lib/proxy-control.ts` spawns and stops it
(`app/api/proxy/{start,stop,status}`, state in `~/.cc-lens/proxy.json`).
`lib/inspector-db.ts` opens the database read-only for `app/api/captures`,
`app/api/live` and `app/api/sessions/[id]/captures`. The schema has a JS writer and a
TS reader (`types/inspector.ts`); change both together.

## Distribution

- `npm run build:dist` runs `next build`, then `bin/prepare-standalone.js` copies
  `.next/static`, `public/` and `proxy/` into `.next/standalone/`.
- `bin/cli.js` (the `cc-tap` binary) runs `.next/standalone/server.js` as a child,
  host `127.0.0.1` unless `--host`/`CC_LENS_HOST`. `push` and `digest` start a silent
  local server and call its API (`/api/export/team`, `/api/digest`).
- `--demo` runs `bin/generate-sample.js` into `~/.cc-lens/demo/.claude/` and sets
  `CLAUDE_CONFIG_DIR`. In development, `CC_LENS_DEMO=1` makes `setupDemoData`
  (`lib/demo-data.ts`) run the same generator into the OS temp dir, unless
  `CLAUDE_CONFIG_DIR` is set.
- `bin/` and `proxy/` are plain CommonJS shipped outside the TypeScript build, so they
  cannot import `lib/` or `types/`. The reverse works: `lib/demo-data.ts` requires
  `bin/generate-sample.js`; `lib/__tests__/` tests `bin/open-path.js` and
  `bin/read-base-path.js`.
- CI also packs the tarball and runs `scripts/smoke-test.mjs` on it; see [RELEASING.md](./RELEASING.md).

## Team mode

`app/api/export/team` builds a `TeamExportPayload` through `redactSessions` (`lib/redact.ts`),
an allowlist: a field not copied there is never exported. `app/api/team/push` requires
`CC_LENS_TEAM_TOKEN` (fails closed unless `CC_LENS_TEAM_INSECURE_LOCAL`), redacts again,
and writes one file per member and machine into `teamDir()`. `lib/team-reader.ts`
keeps the newest per member and machine and aggregates them for `app/api/team`.

## Directories

| Path | Holds |
| --- | --- |
| `app/` | Pages, one folder per route, nearly all client components |
| `app/api/` | Route handlers: the only path from server data to the client |
| `components/` | Feature components by area (`sessions/`, `overview/`, `costs/`, `layout/`...) |
| `components/ui/` | shadcn/ui primitives (`components.json`) and a few shared widgets |
| `lib/` | Readers, parsers, cost and other logic |
| `lib/__tests__/` | Vitest tests (`npm test` runs `lib/**/*.test.ts`) |
| `types/` | Shared types: `claude.ts` (domain and API JSON), `inspector.ts` (captures) |
| `proxy/`, `bin/` | Capture proxy; CLI, sample generator, packaging. Plain Node |
| `scripts/` | `smoke-test.mjs`: installs a packed tarball and checks it serves |

## Boundaries

Serialized names outlive a build. Rename the TypeScript symbol, map at the boundary, keep the name:

- Team export and push payloads (`TeamExportPayload`, `SessionMeta` fields), read by
  other machines and other cc-tap versions; the general `.cclens.json` export
  (`ExportPayload`), read back by import.
- Files on disk: `~/.cc-lens/config.json` (`CcLensConfig`), `pricing.json`,
  `context.json`, `proxy.json`, team dir files, the `inspector.db` schema.
- API JSON consumed by pages, and API route paths (`bin/cli.js` calls
  `/api/export/team`, `/api/digest`, and a hub's `/api/team/push`).
- localStorage keys (`theme`, `cc-sidebar-collapsed`, `cclens_usage_alerts_*`, `wrappedKeys`)
  and URL query params (`from`, `to`, `mode`, `ctx`, `cx`...), which links and `--open` carry.
- Claude Code's field names (`TranscriptLine`, `lib/transcript-line.ts`) are not ours to rename.

## Code standards

New code follows these; each cited file is an example that does.

- Pure logic in `lib/` with a Vitest test: `lib/time-window.ts`, `lib/__tests__/time-window.test.ts`.
- Shared types in `types/`; parsed JSONL lines typed as `TranscriptLine`. No `any` (`no-explicit-any`).
- URL state read with `useSearchParams` inside `Suspense`, written on user action,
  never set in a mount effect: `app/sessions/page.tsx`.
- Browser storage read with `useSyncExternalStore`: `components/theme-provider.tsx`
  (`components/layout/sidebar-context.tsx` still reads in an effect; don't copy it).
- Recharts props typed with Recharts' types: `TooltipContentProps` in `components/overview/peak-hours-chart.tsx`.
- `apiFetch`, not bare `fetch`, in `app/`, `components/`, `lib/`; enforced in `eslint.config.mjs`.
- One named constant per magic value: `RUNNING_WINDOW_MS` in `lib/agent-timeline.ts`.
- React Compiler lint rules (`react-hooks/purity`, `react-hooks/set-state-in-effect`) are fixed, not suppressed.
- Comments only in the cases in [CONTRIBUTING.md](./CONTRIBUTING.md#comments).

## Checks

```bash
npx tsc --noEmit -p .        # types
npm run lint                 # eslint
npm test                     # vitest run
npm run build                # next build
CC_LENS_DEMO=1 npm run dev   # the UI on generated sample data
```

`next build` and `next dev` both write `.next/` (dev under `.next/dev/`).
