# Product

What cc-tap is for and the rules every change keeps. For what each page shows, see
[README: What You Can See](../README.md#what-you-can-see). For what is delivered,
planned or partial, see [ROADMAP.md](./ROADMAP.md) and [LIMITATIONS.md](./LIMITATIONS.md).
Domain terms are defined in [GLOSSARY.md](./GLOSSARY.md); code layout in
[ARCHITECTURE.md](./ARCHITECTURE.md).

## What it is

cc-tap (Claude Code Lens) is a local dashboard over the files Claude Code writes in
`~/.claude/` (or `CLAUDE_CONFIG_DIR`), shipped as the `npx cc-tap` CLI. It is a
debugger for agentic Claude Code sessions. For one session it answers: what did the
agents do, where did the context go, and what did it cost. The README's
[Start With a Question](../README.md#start-with-a-question) table maps each of those
questions, plus "what request did Claude Code send?", to a page.

The first users are Theodo engineers. The repo also carries a personal stats
dashboard inherited from upstream cc-lens (costs, activity, usage gauge, Wrapped).
Those pages get fixes, not new features; new work goes to session investigation.

## Principles

- Local-first. No account, no hosted backend, no telemetry. Reading history never
  uploads it.
- Every network flow is explicit and documented: Live Capture forwarding to Anthropic
  and `cc-tap push` to a hub the user names. Changing one means updating
  [PRIVACY.md](./PRIVACY.md).
- Loopback by default. The CLI and the capture proxy bind to `127.0.0.1`; any other
  host is an explicit opt-in (`--host`, `CC_LENS_HOST`).
- `~/.claude/` belongs to Claude Code. cc-tap reads it; the only write is the Memory
  page editing memory files. Import stays preview-only.
- Missing files give empty states, malformed JSONL lines are skipped, unknown fields
  are ignored, old sessions still show ([COMPATIBILITY.md](./COMPATIBILITY.md)).
- Claude Code's file formats are not a stable API. Parse defensively and cover each
  parsing change with a test.
- Costs are diagnostics, not invoices. A figure is marked as reported or estimated.
- `~/.cc-lens/`, `CC_LENS_*` and `.cclens*.json` keep their names for compatibility.

## Modes

| Mode | Reads | Writes | Leaves the machine |
| --- | --- | --- | --- |
| Local dashboard | `~/.claude/` files; `~/.cc-lens/` config (`config.json`, `pricing.json`, `context.json`) | Memory files (Memory page), `~/.cc-lens/config.json` | Nothing |
| Live Capture | Requests Claude Code sends when launched with `ANTHROPIC_BASE_URL` pointing at the proxy | Gzipped bodies in `~/.cc-lens/payloads/`, index in `~/.cc-lens/inspector.db` | Each request, forwarded to `CC_LENS_UPSTREAM` (default `https://api.anthropic.com`) |
| Team mode | `.cclens-team.json` files in `CC_LENS_TEAM_DIR` (default `~/.cc-lens/team/`) | Pushed exports, on a hub, into its team dir | Only what a member exports or pushes: an allowlisted, redacted metrics file |

Demo mode (`--demo`, or `CC_LENS_DEMO=1` in development) swaps in a generated
fictional `~/.claude/` and is otherwise the local dashboard. See [TEAM.md](./TEAM.md)
for Team setup and [PRIVACY.md](./PRIVACY.md) for retention and redaction.

## Out of scope

From [ROADMAP.md](./ROADMAP.md#what-we-wont-build). A change that heads here needs an
explicit decision first.

- More personal stats pages.
- A hosted service, telemetry, or any automatic upload of transcripts.
- An import that writes into `~/.claude/`.
