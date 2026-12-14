# Design review: Overview, Costs, Insights

A critique of cc-tap's three most-used pages and a working prototype of their
redesign, measured against `main` at `b1f9ade` with the maintainer's real `~/.claude/`
data. The prototype lives on throwaway routes (`/lab/overview`, `/lab/costs`,
`/lab/insights`) so it can be compared side by side with the current pages.

| Document | What it answers |
|---|---|
| [questions-and-pages.md](questions-and-pages.md) | The 7 questions users bring, each of the 19 pages mapped to them, what to merge or delete |
| [heuristic-evaluation.md](heuristic-evaluation.md) | 18 findings against Nielsen's heuristics, severity 0–4, each tied to evidence |
| [naming-and-voice.md](naming-and-voice.md) | One product name, one page-title pattern, voice rules |
| [tokens.md](tokens.md) | OKLCH tokens for both themes, with contrast and colour-blindness validation |
| [charts.md](charts.md) | Every chart on the three pages: the comparison it should support, and whether it does |
| [data-shapes.md](data-shapes.md) | The real data the UI must handle, and endpoint timings |
| [history-checklist.md](history-checklist.md) | The maintainer's own complaints, each resolved or deferred |
| [usability-test.md](usability-test.md) | Five tasks to run with 3–5 teammates on both versions |

## What changed in code

| Change | Files |
|---|---|
| Tokens: `--tap-*` in OKLCH for light and dark, Tailwind `tap-*` colours, a `.tap` scope that maps shadcn variables onto them; light `--primary` moved to the accessible accent | `app/globals.css` |
| Prototype pages on real APIs, 30 s refresh instead of 5 s | `app/lab/*`, `components/tap/*` |
| Nice axis ticks and labels that never repeat | `lib/chart-scale.ts` (+ tests), used by the prototype and `usage-over-time-chart.tsx` |
| Which direction of a delta counts as good | `lib/delta-tone.ts` (+ tests), `components/delta.tsx` `goodWhen`, Overview's cost card uses `down` |
| Folding long tails and grouping scratch folders | `lib/fold-tail.ts` (+ tests) |
| Wrapped banner on tokens in both themes, opacity hover instead of scale | `components/wrapped/promo.tsx` |
| Shell contrast: sidebar labels, ⌘K hint, usage pill | `components/layout/sidebar.tsx`, `top-bar.tsx`, `components/usage/usage-pill.tsx` |

## Proof

None of these is an opinion; each is reproduced by a script in [`audit/`](audit/).

### 1. Distinct style values

Computed styles of every visible element, collected in both themes by
[`audit/collect.js`](audit/collect.js), counted by [`audit/compare.py`](audit/compare.py).
Before: `/`, `/costs`, `/insights`. After: `/lab/overview`, `/lab/costs`, `/lab/insights`.

Page content only (`main .t-page-enter`):

| Property | Before dark | After dark | Before light | After light |
|---|---|---|---|---|
| all colours | 74 | 15 | 76 | 14 |
| color | 19 | 6 | 20 | 7 |
| background-color | 19 | 12 | 19 | 11 |
| border-color | 8 | 3 | 9 | 3 |
| svg-fill | 31 | 0 | 32 | 0 |
| svg-stroke | 18 | 3 | 18 | 3 |
| font-size | 10 | 8 | 10 | 8 |
| font-weight | 4 | 5 | 4 | 5 |
| font-family | 3 | 2 | 3 | 2 |
| letter-spacing | 6 | 6 | 6 | 6 |
| line-height | 14 | 11 | 14 | 11 |
| border-radius | 5 | 6 | 5 | 6 |
| spacing | 12 | 15 | 12 | 15 |
| box-shadow | 3 | 1 | 3 | 1 |

Whole page, including the sidebar and top bar:

| Property | Before dark | After dark | Before light | After light |
|---|---|---|---|---|
| all colours | 88 | 22 | 78 | 21 |
| color | 27 | 9 | 26 | 10 |
| background-color | 23 | 15 | 16 | 14 |
| border-color | 8 | 4 | 8 | 4 |
| svg-fill | 31 | 0 | 26 | 0 |
| svg-stroke | 23 | 4 | 21 | 4 |
| font-size | 10 | 9 | 10 | 9 |
| font-weight | 4 | 5 | 4 | 5 |
| font-family | 4 | 3 | 4 | 3 |
| letter-spacing | 8 | 8 | 8 | 8 |
| line-height | 15 | 12 | 15 | 12 |
| border-radius | 5 | 6 | 5 | 6 |
| spacing | 13 | 15 | 13 | 15 |
| box-shadow | 4 | 2 | 4 | 2 |

Font weight and radius go up by one each (800 for the hero and title, a pill radius
for the range toggle). Spacing goes up from 12 to 15 values because the prototype has
more rows and sections; all values are on Tailwind's 4 px grid except two fractional
ones from `em` padding on the punch highlight.

### 2. axe-core

`agent-browser a11y` (vendored axe-core), every route, both themes, after the page's
data loaded.

**Prototype pages: zero violations of any axe rule, both themes, whole page and
content only.** Colour-contrast nodes, before and after:

| Page | Before dark | After dark | Before light | After light |
|---|---|---|---|---|
| / → /lab/overview (whole page) | 17 | 0 | 23 | 0 |
| / → /lab/overview (content only) | 11 | 0 | 31 | 0 |
| /costs → /lab/costs (whole page) | 7 | 0 | 147 | 0 |
| /costs → /lab/costs (content only) | 1 | 0 | 134 | 0 |
| /insights → /lab/insights (whole page) | 8 | 0 | 27 | 0 |
| /insights → /lab/insights (content only) | 1 | 0 | 5 | 0 |

**Sidebar and top bar** (`a11y --selector aside` / `header`, same page): before 6 + 1
in dark and 13 + 2 in light; after 0 in both themes.

**Every other page**, which only got the shell fix and the light `--primary` change
(page content still uses the old colours, and live data changes between runs, which is
why `/` moves differently from the rest):

| Page | Before dark | After dark | Before light | After light |
|---|---|---|---|---|
| / | 17 | 5 | 23 | 17 |
| /activity | 25 | 17 | 43 | 19 |
| /costs | 7 | 0 | 147 | 133 |
| /export | 8 | 0 | 27 | 1 |
| /history | 58 | 50 | 74 | 50 |
| /insights | 8 | 0 | 27 | 3 |
| /live | 7 | 0 | 28 | 12 |
| /memory | 9 | 1 | 26 | 1 |
| /plans | 52 | 44 | 87 | 45 |
| /projects | 138 | 133 | 207 | 133 |
| projects detail | 60 | 55 | 98 | 87 |
| /sessions | 30 | 23 | 96 | 57 |
| sessions detail | 38 | 31 | 79 | 63 |
| /settings | 7 | 0 | 94 | 76 |
| /tasks | 9 | 1 | 25 | 1 |
| /team | 7 | 0 | 17 | 0 |
| /tools | 164 | 156 | 213 | 189 |
| /usage | 8 | 2 | 22 | 6 |
| /workspace | 7 | 0 | 60 | 0 |
| /wrapped | 6 | 0 | 14 | 0 |
| **Total** | **665** | **518** | **1407** | **893** |

Before, no page had zero contrast violations in either theme; after, 11 of the 40
page-and-theme combinations do.

### 3. First paint in light theme

[`audit/first-paint.sh`](audit/first-paint.sh) sets `theme=light` in `localStorage`
the way a returning user has it, **blocks every JavaScript file**, and screenshots what
the server-rendered HTML and CSS paint before hydration. A `PerformanceObserver` and
a `MutationObserver` installed before any page script log the `dark` class at each
paint.

| Build | Route | `dark` class at DOMContentLoaded, first rAF, first paint, first contentful paint |
|---|---|---|
| `main` | `/` | light, light, light, light |
| `main` | `/costs` | light, light, light, light |
| this branch | `/lab/overview` | light, light, light, light |
| this branch | `/lab/costs` | light, light, light, light |
| this branch | `/lab/insights` | light, light, light, light |

No dark flash on either build: the inline theme script in `app/layout.tsx` already
handles it on `main`, and the prototype keeps it. The page has not hydrated in these
screenshots (`window.next` is undefined):

| `main`, `/` | This branch, `/lab/overview` |
|---|---|
| ![Light first paint of / on main with JavaScript blocked](img/first-paint-light-overview-main.png) | ![Light first paint of /lab/overview with JavaScript blocked](img/first-paint-light-lab-overview.png) |

### 4. Unit tests

`npm test`: 58 files, 476 tests pass, including:

- `lib/__tests__/chart-scale.test.ts` (10): steps of 1, 2, 2.5, 5 × 10ⁿ; ticks start at
  zero and cover the maximum; about five ticks; no repeated label on any axis for maxima
  from 1 to 5 million; quarter steps keep their decimals (`1.25k`); `k`, `M`, `B`; sign and
  currency prefix; empty data.
- `lib/__tests__/delta-tone.test.ts` (5): a rise is good by default; a fall in cost is good
  when lower is better; `none` stays neutral; changes under 0.5% are neutral; no previous
  period is neutral.
- `lib/__tests__/fold-tail.test.ts` (5): keeps the top rows and sums the rest; never folds
  a single leftover row; drops zeros; recognises and groups scratch folders.

`npm run lint`: 0 errors (5 warnings, all in files this change does not touch).
`next build` on an exact copy of this tree: passes.

## How it was measured

- Before: a production build of `origin/main` (`b1f9ade`) on `127.0.0.1:3098`. After:
  a production build of this branch on `127.0.0.1:3097`. Both read the same
  `~/.claude/`, warmed with one request per API before auditing.
- [`audit/run_audit.py <base> <label> <routes> [themes]`](audit/run_audit.py) opens each
  route in a fresh agent-browser session per theme at 1440×900, waits until no skeleton
  is left, then runs `collect.js` and `a11y`. `SCOPE='main .t-page-enter'` restricts both
  to page content, leaving the sidebar and top bar out. Output goes to `$AUDIT_OUT`
  (default `/tmp/cc-tap-design-audit`).
- [`audit/tokens.mjs`](audit/tokens.mjs) prints the contrast table;
  `DATAVIZ_VALIDATOR` points it at the dataviz skill's `validate_palette.js`.

## Not done

- The other pages still use the old colours. The shell fix and the light `--primary`
  change removed 22% (dark) and 37% (light) of their contrast failures; moving each page
  onto the tap primitives is the follow-up.
- The page merges in [questions-and-pages.md](questions-and-pages.md) are a proposal.
- Server work found on the way: `/api/projects` and `/api/tools` are uncached (6 s per
  call), and `/api/sessions` has no `limit` (3.8 MB).
- The usability test has not been run.
- Open question: in 3 of about 16 audit runs, `/lab/overview` opened as the first page
  of a fresh headless browser kept a skeleton for the full 2-minute wait, although the
  content above the fold had loaded. It did not happen by hand or as a second page; those runs were
  repeated and the repeat is what the tables show.
