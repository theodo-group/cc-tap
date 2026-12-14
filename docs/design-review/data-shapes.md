# Data shapes

What one real `~/.claude/` (the maintainer's, in daily use) looks like
through cc-tap's API on 2026-12-08. Ratios and counts only: no paths, prompts or amounts
that identify work. The UI has to handle these shapes, not the even, demo-data ones.

## Volume

| Measure | Value | Design consequence |
|---|---|---|
| Sessions | 1,056 (791 with an AI title, 75%) | A quarter of sessions need a fallback title; lists must page |
| Projects | 61 | Too many for a donut or a legend |
| Scratch or temp projects | 18 of 61 (30%): `/tmp`, `/private/tmp`, Claude desktop's app-support folders, `scratch-*` | Group them before ranking, or they crowd out real projects |
| Sessions per project | max 203, median 2 | Most projects are one-offs |
| Models seen | 14 (incl. a `<synthetic>` pseudo-model) | More than any fixed colour list; filter `<synthetic>` |
| Days with spend (90-day range) | 72 | Gaps are real; bars, not smoothed lines |
| Tool kinds | 137, from 55,814 calls | |
| MCP servers / skills | 24 / 51 | |

## Skew

| Measure | Value | Design consequence |
|---|---|---|
| Top tool share | Bash 80.4% of calls; top 3 = 88.8% | A tool ranking is one bar; show "is it used" next to definitions instead |
| Tools under 0.5% of calls | 129 of 137 | Fold the tail |
| Top project share of cost | 21.9%; top 5 = 74.1% | 5 named rows plus "Everything else" covers it |
| Projects under 1% of cost | 50 of 61 | |
| Top 1% of sessions share of cost | 25.0% | Session lists sort by cost as well as recency |
| Largest day vs median day | 27.6× | Linear axes flatten most days; label outliers instead of a log scale |
| Cache reads | 96.7% of tokens | A token donut is one colour; compare share of tokens with share of cost instead |
| Cache writes | 2.8% of tokens, about a third of list-price cost | The finding the current cache donut hides |

## Endpoint timings

Production build (`next start`), loopback, sequential `curl`. Cold is the first request
after the server starts.

| Endpoint | Cold | Warm | Payload | Notes |
|---|---|---|---|---|
| `/api/stats` | 15.8 s | 0.28 s | 27 KB | First request pays the transcript scan for everyone |
| `/api/costs?range=30d` | 16.3 s if first | 0.15 s | 17 KB | Same scan when it is the first request |
| `/api/projects` | 6.2 s | **6.1 s** | 55 KB | Not cached: every Overview poll pays it |
| `/api/tools` | 6.2 s | **6.1 s** | 35 KB | Not cached |
| `/api/sessions` | 0.18 s | 0.16 s | **3.8 MB** | Every session, every field; Overview polls it every 5 s |
| `/api/usage` | 0.98 s | 0.02 s | 1 KB | |
| `/api/insights?days=30` | 0.15 s | 0.14 s | 1 KB | |
| `/api/activity` | 0.18 s | 0.16 s | 13 KB | |
| `/api/workspace` | 6 ms | 4 ms | 8 KB | |

Overview on `main` polls `/api/stats`, `/api/sessions` and `/api/projects` every 5 s:
about 46 MB and 72 s of server time per minute while the tab is open. The prototype
polls `/api/costs` (twice), `/api/insights`, `/api/usage` and `/api/sessions` every 30 s
and never calls projects or tools. A sessions endpoint with `limit` would remove the
remaining 3.8 MB.

## Account

The usage endpoint detects the plan as Pro for an account whose `organizationType` is
`claude_team`, with both caps uncalibrated. Any percentage of a cap is a guess until the
user calibrates it, so the UI says so.
