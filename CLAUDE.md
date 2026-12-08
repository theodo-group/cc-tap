# cc-tap

## Comments

Code carries its own meaning through names, types, and structure. When a line needs a sentence to be understood, reshape it: rename, extract a function, narrow a type, or pin the behavior with a test.

A comment is written only when it is one of these:

- A license header.
- A one-line gotcha forced by something we cannot change (Claude Code's file formats, the Anthropic API, Next.js, the browser, the OS), with the issue or docs link when one exists.
- A doc comment on an exported API whose contract the signature cannot express.
- `// prettier-ignore`, or a lint suppression for a style-only rule. A rule that catches real bugs gets fixed, not suppressed.
- The `# vX.Y.Z` label after a SHA-pinned GitHub Action.

History belongs in commit messages, plans in issues, and dead code in git.

Before opening a PR, run `/no-comments` on the branch diff.
