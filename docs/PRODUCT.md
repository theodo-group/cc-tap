# Product

What cc-tap is for and the rules every change keeps. For what each page shows, see
[README: What You Can See](../README.md#what-you-can-see). For what is delivered,
planned or partial, see [ROADMAP.md](./ROADMAP.md) and [LIMITATIONS.md](./LIMITATIONS.md).
Domain terms are defined in [GLOSSARY.md](./GLOSSARY.md); code layout in
[ARCHITECTURE.md](./ARCHITECTURE.md).

## What it is

cc-tap (Claude Code Lens) is a local dashboard over the files Claude Code writes in
`~/.claude/` (or `CLAUDE_CONFIG_DIR`) and `~/.claude.json`, shipped as the `npx cc-tap` CLI. It is a
debugger for agentic Claude Code sessions. For one session it answers: what did the
agents do, where did the context go, and what did it cost. The README's
[Start With a Question](../README.md#start-with-a-question) table maps each of those
questions, plus "what request did Claude Code send?", to a page.

The first users are Theodo engineers. The repo also carries a personal stats
dashboard inherited from upstream cc-lens (costs, activity, usage gauge, Wrapped).
From here on, those pages get fixes, not new features (Wrapped's story mode, #37, is the last);
new work goes to session investigation.

## Principles

- Local-first. No account, no hosted backend, no telemetry. Reading history never
  uploads it.
- Every network flow is explicit and documented: Live Capture forwarding to `CC_LENS_UPSTREAM`
  and `cc-tap push` to a hub the user names. Beyond those, only links the user clicks leave
  (Wrapped's X/LinkedIn compose with a caption, the share sheet). Changing any of them means
  updating [PRIVACY.md](./PRIVACY.md).
- Loopback by default. `cc-tap` binds the dashboard to `127.0.0.1` unless `--host`/`CC_LENS_HOST`
  says otherwise; its `push`/`digest` server and the capture proxy always bind to `127.0.0.1`.
  Running from source (`npm run dev`, `npm start`) uses Next's default host, `0.0.0.0`; pass
  `-H 127.0.0.1` to keep it local.
- `~/.claude/` belongs to Claude Code. cc-tap reads it; the only write is the Memory page
  (`PATCH /api/memory`), which creates or overwrites a `*.md` file under `projects/<slug>/memory/`.
  Import stays preview-only.
- Missing files give empty states, malformed JSONL lines are skipped, unknown fields
  are ignored, old sessions still show ([COMPATIBILITY.md](./COMPATIBILITY.md)).
- Claude Code's file formats are not a stable API. Parse defensively and cover each
  parsing change with a test.
- Costs are diagnostics, not invoices. In the dashboard a figure is marked as reported or
  estimated; `cc-tap digest` still prints estimates as an unmarked "Spend".
- Existing `~/.cc-lens/`, `CC_LENS_*` and `.cclens*.json` names stay for compatibility; newer
  additions use `cc-tap`/`CC_TAP_` (`CC_TAP_BASE_PATH`, `cc-tap:` storage keys).

## Modes

| Mode | Reads | Writes | Leaves the machine |
| --- | --- | --- | --- |
| Local dashboard | `~/.claude/` files and `~/.claude.json`; managed settings; `.claude/settings*.json` and `.mcp.json` in project folders Claude Code has run in; `~/.cc-lens/` config (`config.json`, `pricing.json`, `context.json`), team dir, and captures (`inspector.db`, `payloads/`) when present | Memory files (Memory page), `~/.cc-lens/config.json`; exports the user downloads; browser localStorage | Nothing on its own. The user can post a Wrapped caption to X or LinkedIn; `--host` serves everything to the network |
| Live Capture | Requests Claude Code sends when launched with `ANTHROPIC_BASE_URL` pointing at the proxy, and their responses | Gzipped bodies in `~/.cc-lens/payloads/`, index in `~/.cc-lens/inspector.db` (with session id, account uuid, device id), pid/port in `~/.cc-lens/proxy.json`; old captures deleted after `CC_LENS_RETENTION_DAYS` (30) or past `CC_LENS_RETENTION_BYTES` (1 GiB) | Each request, forwarded to `CC_LENS_UPSTREAM` (default `https://api.anthropic.com`) |
| Team mode | Every `cclens-team-export` `*.json` in `CC_LENS_TEAM_DIR` (default `<CC_LENS_CONFIG_DIR or ~/.cc-lens>/team/`) | On a hub: one file per member and machine, `<member>[--<machine>].json`, overwritten by the next push | Only what a member exports or pushes: the allowlist in `lib/redact.ts` (per-session metrics, project folder name, hour-rounded times, tool and model usage; first prompts only with `--titles`), plus member name, optional email and machine |

Demo mode (`--demo`, or `CC_LENS_DEMO=1` on any server, as `vercel.json` does for the hosted
demo) swaps in a generated fictional `~/.claude/` and is otherwise the local dashboard: it still
reads the real `~/.cc-lens/` (captures, team dir, config). See [TEAM.md](./TEAM.md)
for Team setup and [PRIVACY.md](./PRIVACY.md) for retention and redaction.

## Out of scope

From [ROADMAP.md](./ROADMAP.md#what-we-wont-build). A change that heads here needs an
explicit decision first.

- More personal stats pages.
- A hosted service, telemetry, or any automatic upload of transcripts.
- An import that writes into `~/.claude/`.
