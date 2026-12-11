# Token proposal

Defined in `app/globals.css` as `--tap-*` custom properties (light on `:root`, dark on
`.dark`), exposed to Tailwind as `bg-tap-*` / `text-tap-*` / `border-tap-*`, and mapped
onto the shadcn variables inside a `.tap` scope so existing components (Button, Input,
Skeleton) pick them up without edits. So far they are used by the prototype pages, the
Wrapped banner, the delta badges and the usage pill, and the light theme's `--primary` and
`--ring` now point at `accent` (the old `#f97316` was 2.8:1 on white).

## App palette

Outside the `.tap` scope the app runs on zinc neutrals and one tangerine, set on the
shadcn variables in `app/globals.css`. The neutral, accent and contrast tables below
describe the `.tap` scope of the prototype pages; the status and chart values in them
are replaced by these, which both scopes share.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--background` | #f8f8f9 | #101012 | Page |
| `--card` | #ffffff | #19191b | Cards, tables |
| `--foreground` | #18181b | #ededef | Text |
| `--muted-foreground` | #52525b | #b0b0b8 | Secondary text |
| `--border` | #e4e4e7 | #323236 | Dividers, outlines |
| `--primary` | #ff8a1f | #ff8a1f | Fills, bars, icons, focus ring; carries `--primary-foreground` #18181b |
| `--primary-ink` | = `--foreground` | #ffa94d | What `text-primary` resolves to on text |
| `--tap-good` | #15803d | #4ade80 | Better, savings, running |
| `--tap-bad` | #dc2626 | #f87171 | Worse, errors, over budget |
| `--tap-warn` | #eab308 | #facc15 | Warning icons, dots and tints; warning text is `--foreground` in light |
| `--tap-series-1` to `-6` | #ff8a1f #2563eb #16a34a #7c3aed #0f766e #db2777 | #ff8a1f #60a5fa #4ade80 #a78bfa #2dd4bf #f472b6 | Chart series, flags, categories |

Tangerine is 2.4:1 on white, so in light it never colours text: `text-primary` and
`text-tap-warn` resolve to an ink token, and only an `svg` carrying the class takes the
bright value. A darkened orange or yellow reads as brown, which is why there is no
"readable orange". Only `--primary-foreground` on `--primary` (7.5:1) has been measured;
the status and series values have not been run through the contrast and colour-blindness
checks below.

What each colour is for on the Sessions page, and the rule to extend elsewhere: orange marks
selection, the current day and cost; green is usage and healthy status; yellow is compaction;
purple is agent activity; blue is MCP; grey carries structure, grouping and secondary surfaces.

`lib/series-color.ts` cycles the six series. A category list longer than six repeats
colours, and "others" slices are `--muted-foreground`.

Wrapped and the sidebar logo keep fixed palettes in `--wrapped-*` and `--logo-*`.

## Radius

| Class | Size | Use |
|---|---|---|
| `rounded-xs` | 2px | Heatmap cells, keyboard hints |
| `rounded-sm` | 4px | Chips, flag icons, inline code |
| `rounded-md` | 6px | Buttons, inputs, tabs, list rows, alerts, tooltips |
| `rounded-xl` | 8px | Cards, tables, dialogs, chat bubbles |
| `rounded-full` | pill | Pills, dots |

`scripts/hardcoded-styles.mjs`, run by `npm test`, fails on a colour that is not a token
and on a radius outside this scale. Wrapped keeps its own radii.

Cards, tables and controls carry no shadow; only floating layers (popovers, tooltips, dialogs, toasts) do.

## Where the look comes from

Wrapped is the one part of cc-tap with a voice: near-black warm background `#0f0b09`,
cream text `#fff7e6`, one orange `#f97316`, Geist at weight 900 with tight tracking, a
mono upper-case kicker with a `❯` prompt, and a highlighted "punch" line. Toned down for
a dashboard you read every day:

| Wrapped | Dashboard |
|---|---|
| 900 weight everywhere | 800 for the page title and the hero number only; 600–700 for section titles |
| Full-screen orange fields | Orange is the accent for links, the one highlighted series, and the punch wash |
| Cream on black only | A warm paper light theme derived from the same hues (h 50–85) |
| Press Start 2P wordmark | Kept for the logo only |
| `❯` prompts and punch highlight | Kept: the kicker on every page and section, one punch line per page |

## Neutrals

OKLCH; hex is the sRGB value the browser renders.

| Token | Light | Dark | Use |
|---|---|---|---|
| `page` | `oklch(0.975 0.008 80)` #faf6f1 | `oklch(0.155 0.009 50)` #0f0b09 | Page background |
| `surface` | `oklch(0.995 0.004 85)` #fffdfa | `oklch(0.198 0.01 52)` #191411 | Cards, notices, inputs |
| `sunken` | `oklch(0.952 0.01 78)` #f3eee8 | `oklch(0.235 0.011 54)` #221d19 | Bar tracks, hover rows |
| `line` | `oklch(0.905 0.012 75)` #e4dfd7 | `oklch(0.285 0.012 55)` #2f2925 | Dividers, grid lines (decorative) |
| `line-strong` | `oklch(0.625 0.014 70)` #8d867f | `oklch(0.52 0.014 60)` #6f6761 | Input borders, chart baseline (≥ 3:1) |
| `ink` | `oklch(0.215 0.018 50)` #201712 | `oklch(0.965 0.022 85)` #faf3e3 | Body text, numbers |
| `ink-2` | `oklch(0.475 0.016 58)` #635a54 | `oklch(0.775 0.018 72)` #bdb4aa | Secondary text, labels, axis ticks |
| `ink-3` | `oklch(0.6 0.014 62)` #877f78 | `oklch(0.62 0.016 68)` #8d857c | Non-text only: unmarked bars, icons |

There is no third text grey. Text that should be quieter than `ink-2` is a sign it
should be removed.

## Accent and status

| Token | Light | Dark | Use |
|---|---|---|---|
| `accent` | `oklch(0.525 0.17 40)` #b43d01 | `oklch(0.735 0.165 52)` #f88736 | Links, focus ring, primary button |
| `accent-wash` | `oklch(0.945 0.035 62)` #ffe8d6 | `oklch(0.27 0.045 50)` #381f11 | Punch highlight, Wrapped banner |
| `on-accent` | = `surface` | = `page` | Text on an accent fill |
| `good` | `oklch(0.5 0.1 190)` #02736e | `oklch(0.84 0.11 185)` #6ae2d4 | Delta judged better, savings |
| `bad` | `oklch(0.53 0.19 27)` #c22826 | `oklch(0.7 0.17 22)` #f66c6d | Delta judged worse, errors, over budget |
| `warn` | `oklch(0.525 0.12 66)` #975a03 | `oklch(0.83 0.14 82)` #f4be4f | Medium-impact suggestions, usage above 70% |

`good` is teal, not green: the first green candidate (`oklch(0.78 0.15 150)` in dark)
was ΔE 2.7 from `bad` under deuteranopia, which fails. Status colours always ship with
an icon and a word ("better", "worse", "High impact"), never colour alone.

## Chart palette

The dataviz skill's validated reference order, stepped per theme. Assigned in this
order, never cycled; a seventh series folds into "Everything else".

| Slot | Light | Dark |
|---|---|---|
| 1 | #f47230 | #e76624 |
| 2 | #257de0 | #338ced |
| 3 | #00b894 | #00a888 |
| 4 | #6a4ce2 | #9887ef |
| 5 | #ee7fac | #e24d8b |
| 6 | #f2a600 | #d28e05 |

The prototype needs only slot 1: every chart on the three pages is single-series, with
orange marking the days or rows the text talks about and `ink-3` for the rest.

## Validation

### Text and UI contrast (WCAG 2 ratio and APCA Lc)

52 pairs, all passing. Computed with the dataviz skill's `contrast()` and `apca()`.

| Mode | Pair | WCAG | APCA Lc | Needs | Result |
|---|---|---|---|---|---|
| light | ink on page | 16.36 | 99.3 | 4.5:1 text | PASS |
| light | ink-2 on page | 6.25 | 78.1 | 4.5:1 text | PASS |
| light | accent on page | 5.41 | 73.0 | 4.5:1 text | PASS |
| light | good on page | 5.30 | 72.9 | 4.5:1 text | PASS |
| light | bad on page | 5.38 | 72.3 | 4.5:1 text | PASS |
| light | warn on page | 5.16 | 72.3 | 4.5:1 text | PASS |
| light | ink-2 on sunken | 5.83 | 73.5 | 4.5:1 text | PASS |
| light | good on sunken | 4.95 | 68.3 | 4.5:1 text | PASS |
| light | warn on sunken | 4.82 | 67.7 | 4.5:1 text | PASS |
| light | accent on accent-wash | 4.92 | 66.7 | 4.5:1 text | PASS |
| light | on-accent on accent | 5.73 | 82.1 | 4.5:1 text | PASS |
| light | line-strong on page | 3.34 | 58.4 | 3:1 UI | PASS |
| light | ink-3 on page | 3.66 | 61.7 | 3:1 non-text | PASS |
| dark | ink on page | 17.72 | 100.0 | 4.5:1 text | PASS |
| dark | ink-2 on page | 9.58 | 62.3 | 4.5:1 text | PASS |
| dark | accent on page | 7.94 | 53.8 | 4.5:1 text | PASS |
| dark | good on page | 12.54 | 77.4 | 4.5:1 text | PASS |
| dark | bad on sunken | 5.79 | 45.6 | 4.5:1 text | PASS |
| dark | warn on sunken | 9.80 | 70.6 | 4.5:1 text | PASS |
| dark | accent on accent-wash | 6.20 | 50.9 | 4.5:1 text | PASS |
| dark | on-accent on accent | 7.94 | 55.7 | 4.5:1 text | PASS |
| dark | line-strong on surface | 3.30 | 23.2 | 3:1 UI | PASS |
| dark | ink-3 on surface | 5.03 | 36.9 | 3:1 non-text | PASS |

The worst pair per row family is shown; the full 52-row table is produced by the
script in [`audit/tokens.mjs`](audit/tokens.mjs).

APCA caveat: in dark, `accent` and `bad` sit at Lc 46–54, which APCA accepts for
semibold text from 14 px and large text, not for body copy. The prototype only uses
them at weight 600 or above. Body text is `ink` or `ink-2` (Lc ≥ 60).

### Chart palette (dataviz `validate_palette.js`)

```
Palette (light, surface #fffdfa, categorical): 6 slots
  [PASS] Lightness band         all 6 inside L 0.43–0.78
  [PASS] Chroma floor           all 6 >= 0.1
  [PASS] CVD separation         worst adjacent #f2a600↔#ee7fac ΔE 17.0 (deutan) · tritan 5.6
  [PASS] Normal-vision floor    worst adjacent #f2a600↔#ee7fac ΔE 20.5 (normal)
  [WARN] Contrast vs surface    below 3:1 — relief required (visible labels or table view)
  → ALL CHECKS PASS

Palette (dark, surface #191411, categorical): 6 slots
  [PASS] Lightness band         all 6 inside L 0.48–0.7
  [PASS] Chroma floor           all 6 >= 0.1
  [PASS] CVD separation         worst adjacent #d28e05↔#e24d8b ΔE 14.6 (deutan) · tritan 3.9
  [PASS] Normal-vision floor    worst adjacent #00a888↔#338ced ΔE 19.4 (normal)
  [PASS] Contrast vs surface    all 6 >= 3:1
  → ALL CHECKS PASS
```

The light WARN obliges relief: every prototype chart prints its values (bar lists) or
offers "Show as a table" (daily bars), and marked bars carry a text label.

### Status pair

```
light  #c22826 ↔ #02736e   CVD ΔE 12.2 (protan)   normal ΔE 27.5   PASS
dark   #f66c6d ↔ #6ae2d4   CVD ΔE 15.6 (deutan)   normal ΔE 31.1   PASS
```

The same run reports the light `good` below the categorical chroma floor (0.086; teal at
L 0.5 cannot be more saturated in sRGB) and the dark pair outside the categorical
lightness band. Both checks are for chart fills, and the validator scopes them to
categorical palettes; status colours here are text, which the contrast table covers.
