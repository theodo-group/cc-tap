# Chart review

For each chart on Overview, Costs and Insights (`main` at `b1f9ade`): the comparison it
should let a reader make, whether it does, and what the prototype does instead. Data
shapes are from [data-shapes.md](data-shapes.md).

## Overview

| Chart | Comparison it should support | Does it? | Problems | Prototype |
|---|---|---|---|---|
| 4 stat cards with sparklines | Is this number higher or lower than last period, and is that good? | Partly | Delta colour ignores direction (spend up = green). Sparklines have no axis, so a 27× spike and a 2× bump look alike. Hardcoded hex accents per card | One hero (spend) with a worded, direction-aware delta; a 4-cell stat strip with no sparklines |
| Usage over time (area, messages and sessions) | How busy was each day? | No | Two measures of different scale (messages in the thousands, sessions in tens) on one axis: sessions is a flat line at the bottom. Tick formatter `(v/1000).toFixed(0)+'k'` prints duplicates (`1k, 2k, 2k`). Smoothed `monotone` curves invent values between days | Replaced by daily spend bars; ticks fixed on the existing chart with `niceScale` |
| Model breakdown donut | Which models carry the tokens? | No | 14 models on real data, 10 colours cycled, so 4 pairs share a colour. A `<synthetic>` pseudo-model is a slice. 96.7% of tokens are cache reads, so the donut mostly shows which model read the most cache, not which model did the work. Angles are the hardest encoding to compare | Costs' "Which models" bar list by cost, top 4 plus "Everything else" |
| Project activity donut | Which projects take the effort? | Partly | Keeps 5 projects plus "others"; with 61 projects and the top one at 22% of cost, "others" is often the biggest slice. Scratch folders (30% of projects) compete with real ones | Costs' "Which projects" bar list, scratch folders grouped, tail folded with a count |
| Peak hours | When in the day do I work? | Yes | Top-3 hours highlighted by a second amber that fails 3:1 on light. Belongs with streaks in Wrapped, not on a start page | Removed from Overview (see the page map) |

## Costs

| Chart | Comparison it should support | Does it? | Problems | Prototype |
|---|---|---|---|---|
| Cost over time (stacked by model) | Which days cost most, and which model drove them? | Partly | 13 hardcoded model colours, several within ΔE 10 of each other (Opus 5.5 `#b91c1c` vs Opus 5 `#ef4444`, three Fable pinks); a stack of 9 series cannot be read except for the bottom one. Axis `$${v.toFixed(2)}` prints `$1234.56`. Daily spend is heavy-tailed (max day 27.6× the median), so a linear axis flattens most days | Single-series daily bars with nice ticks (`$0, $250, $500, $750, $1k`); the days the text talks about are orange and labelled with their multiple; every bar opens that day's sessions; "Show as a table" lists every value with the same links for keyboard users. The model split moves to its own ranked list |
| Cost by project (horizontal bars) | Which projects cost most? | Partly | Keeps 12 of 61 and drops the rest silently, so the bars do not add up to the total. Orange with opacity falling by rank: colour encodes rank, which the dataviz rules forbid (a filter repaints the survivors). Labels are raw folder names, including temp paths | Bar list with value and share of total, scratch folders grouped, "Everything else (n folders)" |
| Model token table | What did each model cost, and at what rate? | Yes | Dense; rates and totals mixed in one table | Split: "Which models" for the answer, a collapsed "Rates used" table for the audit (answers the History question about whether a new model's rates are taken into account) |
| Cache efficiency donut | How much did caching save? | No | A donut of cache reads (96.7%) vs direct input is one full ring. The useful comparison, share of tokens vs share of cost by token kind, is not shown | "What each kind of token cost": share of tokens next to share of list-price cost for input, output, cache write, cache read. On real data cache writes are 3% of tokens and 35% of cost, the finding the donut hides |

## Insights

| Chart | Comparison it should support | Does it? | Problems | Prototype |
|---|---|---|---|---|
| Anomaly list (no chart) | Which days were unusual, and compared with what? | Partly | Dates and amounts without the context of the surrounding days; no link to the sessions of that day; does not say only the last 14 days are checked | Daily bars with anomalies marked and labelled (`16×`), plus a ranked list where each row links to the Sessions page filtered to that day |
| Suggestion cards | What should I change, and what is it worth? | Partly | Severity only by badge colour; the billing-plan tip is counted as a saving | Severity by bar, icon and word; billing tip labelled as conditional |

## Rules the prototype charts follow

Checked against the dataviz skill's anti-patterns:

- **Ticks**: `niceScale` picks a step from 1, 2, 2.5, 5 × 10ⁿ for about five ticks, the
  top tick is the first multiple of the step at or above the data, and
  `formatAxisValue` chooses decimals from the step so labels never repeat
  (`lib/chart-scale.ts`, 10 tests).
- **Skew**: no log axis (readers misjudge it); instead the outliers are labelled with
  their multiple of the median and the full values are one click away in a table.
- **Duplicates and tails**: at most 4–6 named rows, then "Everything else" with a count;
  zero rows dropped; scratch folders grouped before folding (`lib/fold-tail.ts`, tested).
- **Colour follows meaning, not rank**: one accent for "the rows this text is about",
  `ink-3` for the rest.
- **One axis**: no chart puts two measures on one scale.
- **Accessible**: every chart has a text equivalent (a table, or values printed next to
  bars) and an `aria-label` saying what is marked.
