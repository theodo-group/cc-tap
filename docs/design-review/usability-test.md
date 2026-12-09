# Five-task usability test

A moderated test to run with 3–5 teammates on the current pages (`/`, `/costs`,
`/insights`) and the prototype (`/lab/overview`, `/lab/costs`, `/lab/insights`). It tests
whether the redesign answers Q2–Q4 of [questions-and-pages.md](questions-and-pages.md)
faster and with fewer wrong answers, not whether people like it.

## Setup

- Each participant uses **their own** `~/.claude/` data on their own machine
  (`npx cc-tap` for old, the branch build for new), so answers are real and private.
  The moderator never sees the numbers, only whether the answer matches the check below.
- Counterbalance: odd-numbered participants do old then new, even-numbered new then old.
  Between versions, change the period they are asked about (30 days, then the 30 days
  before) so they cannot reuse an answer.
- Start each task from the version's start page (`/` or `/lab/overview`), browser
  full-screen, light or dark as they usually use it.
- Think-aloud on, moderator silent except to repeat the task. Screen-record with
  consent.
- Before starting, ask: "How often do you open cc-tap?" and "Are you on a subscription
  or an API key?" (task 4 depends on it).

## What to record for every task

| Measure | How |
|---|---|
| Success | Pass, pass with help (moderator repeated or hinted), fail (gave up or wrong answer) |
| Time on task | From the end of reading the task to the participant saying the answer; stop at 3 minutes |
| First click | The first element clicked or hovered with intent. Right if it is on the path below |
| Wrong turns | Page changes that leave the path |
| Confidence | "How sure are you, 1 to 5?" after each task |
| Quote | One sentence that explains a failure or a hesitation |

## Tasks

**Task 1: Is spend going up?**
"Over the last 30 days, did you spend more or less with Claude Code than in the 30 days
before? By roughly how much?"
- Success: correct direction and within ±10 percentage points of the true change. The
  moderator checks it afterwards with `/api/costs?range=all` on the participant's machine.
- Path (new): the hero on Overview. Path (old): Overview's cost card delta, or Costs.
- Watch for: reading a green delta on rising spend as "good".

**Task 2: The worst day**
"Which single day in the last 30 days cost the most, and roughly what did it cost?
Open the sessions from that day."
- Success: right date, amount within 10%, and a Sessions list filtered to that day is
  on screen.
- Path (new): click the tallest bar in Overview's day-by-day chart (every bar opens
  that day's sessions), or a row of Insights' anomaly list. Path (old): Costs' cost-over-time tooltip, then Sessions with a
  manual date filter.
- Watch for: tick labels misread, a large unmarked day treated as normal.

**Task 3: Pick up where you left off**
"You closed your terminal by mistake. Resume the session you were last working in."
- Success: a working `claude --resume <id>` in their terminal for their most recent
  session (any session that was active in the last hour passes).
- Path (new): Overview's "Pick up where you left off", "resume". Path (old): Sessions,
  open the session, find the id.
- Time: this is the task most likely to show a large difference; time the copy, not the
  terminal.

**Task 4: Can this cost less?**
"Is there something about how you use Claude Code that is costing you money? What would
you change, and what would it save?"
- Success: names a suggestion the page shows **and** correctly says whether its saving
  applies to them (a subscription user must not claim the plan-optimizer saving).
- Path (new): Insights; or Costs' token-kind table. Path (old): Insights.
- Watch for: quoting the headline saving without its condition.

**Task 5: Which project, which model**
"Which project cost the most this month, and which model did most of that spending?"
- Success: right project (scratch folders do not count as a project), right model.
- Path (new): Costs, "Which projects" and "Which models". Path (old): Costs, the
  project bar chart and the model table; or Overview's donuts.
- Watch for: picking a temp folder; reading donut angles.

## After the five tasks

- Single Ease Question per version (1–7: "Overall, how easy was it to find answers?").
- "Was there anything you expected to find and did not?" Write down every page or
  number named: it feeds the page map.

## Reading the results

With 3–5 people, report per task: successes out of n, median time, and every failure
with its quote. Do not average across tasks or compute significance. The redesign is
worth taking further if, on tasks 1–3, it has no more failures than the old version
and a median time at least a third lower; any task where the new version fails more
often is a finding to fix before rollout, whatever the times say.
