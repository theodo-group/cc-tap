# Questions and pages

The questions a cc-tap user comes to answer, taken from [PRODUCT.md](../PRODUCT.md), the
README's "Start With a Question" table, and the maintainer's own prompts about cc-tap in
`~/.claude/history.jsonl` (see [history-checklist.md](history-checklist.md)).

| # | Question | Who asks it | Evidence it is asked |
|---|---|---|---|
| Q1 | What did this session do, and where did its context and money go? | Anyone debugging a run | PRODUCT.md ("a debugger for agentic Claude Code sessions"), README |
| Q2 | Where can I pick up again, and which session was that? | Anyone after a crash, a context switch or a colleague's question | History: after a crash, the maintainer asked Claude to list recent sessions with ids to resume; a colleague asked how to find the session behind a file change |
| Q3 | What did Claude Code cost, and is it going up? | Individuals and leads | Overview, Costs, Insights all answer it; History: two prompts about whether new model rates are used |
| Q4 | How close am I to my plan's limits right now? | Subscription users mid-session | Usage page; the 5-hour window is the only number that changes what you do in the next hour |
| Q5 | How is Claude Code set up on this machine, and is any of it used? | Power users, people tuning skills/MCP/hooks | Workspace, Tools, Memory, Settings, Plans and Tasks each answer part of it |
| Q6 | What request did Claude Code actually send? | People chasing hidden token use | Live page; History: the egress proxy idea came from calls users did not know about |
| Q7 | How does my team use it, and how do I hand a session to someone? | Leads, pairs | Team, Export, session bundle |

Wrapped answers "what did my year look like?". It is seasonal and social rather than a
question people come back with, so it is not in the table.

## Page map

Pages are the sidebar destinations on `main` at `b1f9ade` (19 including the two detail routes).
"Primary" is the one question the page should be judged against.

| Page | Primary | Also | Verdict |
|---|---|---|---|
| Overview `/` | Q3 | Q2, Q4 | **Keep, rebuild** as the start page: spend and its trend, the 5-hour window when it matters, recent sessions to resume. Today it is a wall of 4 stat cards, 2 donuts, an area chart, a peak-hours chart and a table polled every 5 s |
| Sessions `/sessions` | Q2 | Q1 | Keep. Absorb History's search (below) |
| Session detail | Q1 | | Keep. The product's core |
| Live `/live` | Q6 | | Keep |
| Projects `/projects` | Q3 | Q2 | Keep, but group scratch folders: 18 of 61 projects (30%) are temp or scratch folders |
| Project detail | Q3 | Q1 | Keep |
| Costs `/costs` | Q3 | | **Keep, absorb Insights** |
| Insights `/insights` | Q3 | | **Merge into Costs**. Same data (`/api/costs` and `/api/insights` both price the same sessions), same question ("can this cost less?" is the second half of "where did the money go?"). On real data it shows one suggestion, which is a billing tip rather than a habit |
| Usage `/usage` | Q4 | | Keep. Promote its 5-hour number to Overview when above 70% |
| Activity `/activity` | none | Q3 | **Merge**: the daily chart already lives on Overview/Costs; streaks and peak hours belong to Wrapped. PRODUCT.md says this inherited stats page gets fixes, not features |
| Tools `/tools` | Q5 | | **Merge into Workspace** as a "used" column: 137 tool kinds, Bash is 80% of 55,814 calls and 129 kinds are under 0.5% each, so a ranking chart is one bar and a long tail. The question is "which of my skills and MCP servers are used", which needs the definitions next to the counts |
| Workspace `/workspace` | Q5 | | **Keep as the setup hub** with tabs: Definitions, Tools used, Memory, Settings, Plans |
| Memory `/memory` | Q5 | | Merge into Workspace (tab) |
| Settings `/settings` | Q5 | | Merge into Workspace (tab) |
| Plans `/plans` | Q5 | | Merge into Workspace (tab) |
| Tasks `/tasks` | Q5 | | **Delete from the nav**: empty on real data; show it inside Workspace only when `~/.claude/tasks/` has files |
| History `/history` | Q2 | | **Merge into Sessions** as a prompt search whose results link to their session. Today history entries do not link anywhere, which is why "find the session behind X" has no answer |
| Export `/export` | Q7 | | Merge into Team (export is how a member feeds a hub) |
| Team `/team` | Q7 | | Keep |
| Wrapped `/wrapped` | none | | Keep as a seasonal entry (banner until early January), out of the permanent nav after that |

Result: 10 permanent destinations (Overview, Sessions, Live, Projects, Costs, Usage,
Workspace, Team, plus the two detail pages) instead of 19. The sidebar setting shipped in #54
lets people hide pages; merging removes the need to.

## Unserved question

Q2's second half, "which session changed this file?", has no page. The data exists:
`Edit`/`Write` tool calls carry `file_path`. A file-path search in ⌘K that lists sessions
and the turn of each edit would answer it. This is deferred: it needs a server-side index,
which is outside a design change.
