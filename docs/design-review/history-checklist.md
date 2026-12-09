# History complaints checklist

The maintainer's prompts about cc-tap in `~/.claude/history.jsonl` (179 entries,
September to December 2026), read as usability findings. Prompts about git, PRs, CI and
releases are left out; what remains is every prompt that reports friction with the
product or asks it a question it could not answer. Paraphrased, not quoted.

| # | Finding (paraphrased) | Heuristic finding | Status |
|---|---|---|---|
| 1 | Are the newest model's (cheaper) cache-read rates used in the costs? Asked twice, after two model launches | 18 | **Resolved in the prototype**: Costs has a "Rates used for the N models in this period" table with the source (`lib/pricing.ts` and `~/.cc-lens/pricing.json`) |
| 2 | A colleague asked how to find the session that made a given file change | 13 | **Deferred**: needs a file-path index; specified in [questions-and-pages.md](questions-and-pages.md#unserved-question) |
| 3 | Logo and the sidebar/main borders misaligned open and closed; one sidebar button a different height | | Resolved on `main` before this review (`9f4866b`). Not re-tested here |
| 4 | Token use people did not know about (background summarisation calls) cannot be seen | | Out of scope for design: Live Capture covers it; listed for completeness |
| 5 | Wrapped felt flat and lifeless | | Resolved by the Wrapped rework (#37); its language is now the source of the token proposal |
| 6 | Pixelated icons on large screens | | Resolved by vector icons in Wrapped (#37) |
| 7 | Memory growth after leaving the dev server and a tab open overnight | 3 | Server side fixed on `main` (#40, caches on `globalThis`). **Client side partly resolved**: the prototype polls every 30 s instead of 5 s and skips projects/tools. **Deferred**: a paged sessions endpoint and a server cache for projects/tools |
| 8 | Too many tabs; asked for a setting to choose which pages show | 7 | Setting shipped (#54). **Proposed**: merge 19 destinations into 10 ([questions-and-pages.md](questions-and-pages.md)) |
| 9 | ⌘K did not suggest the Insights page | | Resolved on `main` (#55) |
| 10 | Remove the Overview tab and make the logo go home | | Resolved on `main` (#54) |
| 11 | ⌘K has no visible hover and cannot be used by keyboard only | | Resolved on `main` (#55). Not re-audited: the audit does not open dialogs |
| 12 | The design feels like generic AI output; asked three times to be more creative and pragmatic | 11 | **Resolved in the prototype**: one accent, warm neutrals and the Wrapped kicker/punch language; 15 colours instead of 74 on the three pages (dark; 14 instead of 76 in light) |
| 13 | The Wrapped banner is broken in the light theme | 15 | **Resolved**: banner on the tap tokens in both themes |
| 14 | No consistent colour palette across the app | 11 | **Resolved for the prototype and shell**: [tokens.md](tokens.md). **Deferred**: moving the other 16 pages onto the tokens |
| 15 | The footer hover is broken | | Resolved on `main` (footer replaced by the version number). Not re-tested |
| 16 | An unexplained letter in a screenshot | | **Needs clarification**: most likely the Next.js dev-tools "N" badge, which overlaps the sidebar footer in dev mode (visible in this review's dev screenshots; absent in production builds). If so, `devIndicators: false` in `next.config.ts` removes it |
| 17 | After a crash, needed the ids of the sessions from five minutes earlier to resume them | 12 | **Resolved in the prototype**: Overview's "Pick up where you left off" has a "resume" button per session that copies `claude --resume <id>` |
| 18 | Pages without a `g` keyboard shortcut | | **Deferred**: tracked as an issue by the maintainer; merging pages reduces the number needed |
| 19 | The sidebar animation feels laggy | | Resolved on `fix/motion-audit` (transform-only slide), not on `main` yet |
| 20 | How do I launch Wrapped from the CLI? | | **Deferred**: documentation, not design |
