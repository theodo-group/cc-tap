# Naming and voice

Consistent with [GLOSSARY.md](../GLOSSARY.md), which already makes **cc-tap** the product
name and lists the competitors as mismatches.

## One product name

**cc-tap**, lower case, always, including at the start of a sentence and in the logo text.

| Today | Where | Becomes |
|---|---|---|
| Claude Code Lens | `<title>` of every page, `bin/cli.js`, OpenGraph | cc-tap |
| CC Tap | `sidebar-logo.tsx` | cc-tap (the pixel wordmark can keep its own glyphs) |
| Claude Code Analytics | Overview and Sessions titles | page name only (see below) |
| claude-code-lens · settings / tasks / plans | three page titles | page name only |
| cc-lens | `~/.cc-lens/`, `CC_LENS_*` | unchanged: compatibility names (PRODUCT.md) |

"Claude Code" stays the name of the thing being observed, never part of ours.

## One page-title pattern

Each page has three parts, shown in this order:

1. **Kicker**: the page name from the sidebar, mono, upper case, with the `❯` prompt
   from Wrapped. `❯ COSTS`. This is the "where am I" cue.
2. **Title**: the question the page answers, or its answer, in sentence case, no
   final full stop. Under 40 characters. `Where the money went`, `Your last 30 days`,
   `Can this cost less?`.
3. **Lede** (optional): one sentence on what the numbers are and where they come
   from. `Estimated at API list prices. 155 of 158 sessions use the cost Claude Code
   reported.`

Browser tab: `<Page name> · cc-tap`, for example `Costs · cc-tap`. Detail pages put the
object first: `<session title> · Sessions · cc-tap`.

No file paths as subtitles (`~/.claude/history.jsonl`, `~/.claude/tasks/`): the source
belongs in the lede, in words, when it matters.

## Voice

- Say what the number is before what it means: "Estimated spend, last 30 days", then the
  figure, then "down 1% vs the 30 days before (better)".
- Name direction and judgement separately. A delta says up or down in words, the
  colour and the word "better"/"worse" say whether that is good. Never colour alone.
- Costs are diagnostics, not invoices (PRODUCT.md): say "estimated" or "reported", never
  "you paid".
- Savings are conditional when they are: "only if you pay by API key".
- Counts use the glossary's nouns: session, project, sub-agent, turn, response.
  Not "conversation", "chat", "task agent".
- Buttons are verbs on the object: "Set budget", "Change budget", "Show as a table",
  "resume". Not "Submit", "OK", "Click here".
- Empty and error states say what happened and what happens next: "Could not load
  costs: /api/costs answered 500. It retries every 30 seconds."

## Terms this review adds to the glossary

None yet: "kicker", "lede" and "punch" are design vocabulary for this document, not domain
terms. If the tap primitives graduate from the prototype, `PageHeader`, `Hero` and
`StatStrip` go into the glossary's UI section with these meanings.
