# Contributing to Claude Code Lens

Thanks for helping improve `cc-tap`. This project reads private local Claude Code data, so contributions should preserve the local-first, no-telemetry model.

## Development Setup

Requirements:

- Node.js 24 or newer
- npm
- Claude Code data in `~/.claude/` for realistic local testing

Install and run:

```bash
npm install
npm run dev
```

Open the local URL shown by Next.js, usually <http://localhost:3000>.

Run the same lint, test, and build checks as CI before opening a code PR:

```bash
npm run lint
npm test
npm run build
```

When changing CLI packaging, proxy bundling, or build-path behavior, also run
`npm run build:dist` and smoke-test `node bin/cli.js` from that standalone build.
Documentation-only changes should be checked for relative links, command names,
and agreement with the implementation; they do not require a new application build.

## Project Structure

Data flow, boundaries and code standards are in [ARCHITECTURE.md](ARCHITECTURE.md); domain terms in [GLOSSARY.md](GLOSSARY.md); motion rules in [ANIMATION.md](ANIMATION.md).

- `app/`: Next.js app routes and API routes
- `components/`: shared UI and dashboard components
- `lib/claude-reader.ts`: local Claude Code file readers
- `lib/replay-parser.ts`: session JSONL replay parsing
- `lib/pricing.ts`: token and cost estimation
- `lib/agent-timeline.ts`, `lib/workflow-runs.ts`: agent/workflow investigation
- `lib/session-ledger.ts`, `lib/reported-cost.ts`: per-turn and reported costs
- `lib/redact.ts`: Team export allowlist
- `lib/session-bundle.ts`, `lib/bundle-redact.ts`, `bin/session-bundle.js`, `bin/zip.js`: shareable session bundle (export, redaction, `--open <bundle>`)
- `lib/__tests__/`: Vitest coverage
- `proxy/`: raw API forwarding and local capture storage
- `types/claude.ts`: shared app types
- `bin/cli.js`: published `cc-tap` CLI entrypoint

## Contribution Guidelines

- Keep ordinary use local-first and free of telemetry or required hosted services.
  Team pushes and proxy forwarding are explicit network flows; document changes
  to their destinations, data, and consent rather than introducing silent uploads.
- Treat `~/.claude/` content as private user data.
- Bind local servers to loopback by default unless the user explicitly opts into another host.
- Prefer small PRs with a clear user-facing outcome.
- Add focused tests when changing parsing, pricing, import/export, or filesystem behavior.
- Preserve compatibility with missing, partial, or malformed Claude Code files.
- Avoid broad refactors unless they directly support the change.
- Take every colour and border radius from `app/globals.css`: no hex, `rgb()`, Tailwind palette class (`text-amber-500`) or `white`/`black` class, and no radius outside `rounded-xs`, `-sm`, `-md`, `-xl`, `-full` and `-none` (chips `sm`, controls `md`, containers `xl`), in `app/`, `components/` or `lib/`. `npm test` fails on one; `npm run check:styles` lists them.
- Give every clickable a pointer cursor and a visible hover effect, and nothing else either; a control inside a clickable row gets its own. See [Clickable elements](ANIMATION.md#clickable-elements).
- Let names, types, and tests explain the code; see [Comments](#comments).

## Comments

Code carries its own meaning through names, types, and structure. When a line needs a sentence to be understood, reshape it: rename, extract a function, narrow a type, or pin the behavior with a test.

A comment is written only when it is one of these:

- A license header.
- A one-line gotcha forced by something we cannot change (Claude Code's file formats, the Anthropic API, Next.js, the browser, the OS), with the issue or docs link when one exists.
- A doc comment on an exported API whose contract the signature cannot express.
- `// prettier-ignore`, or a lint suppression for a style-only rule. A rule that catches real bugs gets fixed, not suppressed.
- The `# vX.Y.Z` label after a SHA-pinned GitHub Action.

History belongs in commit messages, plans in issues, and dead code in git. Claude Code users can run `/no-comments` on their diff.

## Testing Changes Manually

For parser or filesystem changes, test at least these cases:

- default `~/.claude/`
- custom `CLAUDE_CONFIG_DIR`
- missing config directory
- empty projects directory
- malformed JSONL line
- sessions with tool calls, compaction, and cache tokens

Example custom profile run:

```bash
CLAUDE_CONFIG_DIR=~/.claude-work npm run dev
```

## Pull Request Checklist

- [ ] Local browsing keeps user data local; any explicit sharing/capture flow is documented.
- [ ] `npm run lint` passes.
- [ ] `npm test` passes.
- [ ] `npm run build` passes.
- [ ] New comments fit the [allowed cases](#comments); narration, history, and commented-out code are removed.
- [ ] User-facing behavior is documented when relevant.
- [ ] Screenshots or short recordings are included for visible UI changes.
- [ ] Parser/filesystem changes handle missing or malformed local files.
- [ ] README, roadmap, and limitations agree on whether a capability is delivered,
      partial, or proposed; unreleased changes are not presented as npm releases.

## Reporting Security Issues

Please do not open a public issue for vulnerabilities involving private data exposure. See [SECURITY.md](SECURITY.md) for reporting guidance.
