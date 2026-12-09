---
name: qa-pr
description: "Boot a PR on demo data and have Browser QA judge it from the frontend and product side."
disable-model-invocation: true
---

# QA a PR

Serve the change, spawn Browser QA against it, verify its report, tear down.

## Scope

The caller's argument: a PR number, a branch, or nothing for the current branch including the working tree. Add `--base-path /qa` when the diff adds or changes links, `fetch` calls, or static assets.

## Steps

1. Gather intent. For a PR: `gh pr view <n> --json title,body,url,baseRefName,files` and any linked issue. Otherwise: commits and diff against `main`. Done when you can state in one sentence what a user should see change, and you have the list of changed files.
2. Serve it: `.claude/skills/qa-pr/qa-env.sh up [<pr>|<ref>] [--base-path /qa]`. It prints `QA_DIR`, `URL` and `REF`. On failure, read the head of `QA_DIR/dev.log` or `QA_DIR/install.log`, report it, and stop; a change that does not boot is the verdict.
3. Spawn the `Agent` tool with `subagent_type: "browser-qa"`, `model: "sonnet"` (`"opus"` for a change spanning several pages, never `"fable"`). Pass `URL`, `QA_DIR`, `REF`, the base path if any, the intent sentence, the PR body, and the changed-file list. Do not restate its charter.
4. Verify the report. Open every screenshot a blocker or major cites and confirm it shows the claim. Re-run one doubtful repro yourself with `agent-browser --session qa-<basename QA_DIR>`. Reject findings outside the diff's blast radius unless they are blockers, and findings without evidence. Check that each changed user-facing file maps to a walked or untested surface; send the agent back once, naming the gaps, if any are missing.
5. Tear down: `.claude/skills/qa-pr/qa-env.sh down <QA_DIR>`. Report and evidence stay in `QA_DIR`.
6. Report to the user: verdict, findings by severity with route and one-line repro, untested surfaces, rejected findings with the reason, and the `QA_DIR/report.md` path. For a PR, offer to post the verdict and findings as a PR comment with `COMMENT_AUTHOR=$(gh api user -q .login) .github/scripts/upsert-pr-comment.sh <repo> <pr> browser-qa-local <body-file>`, which updates the user's own earlier local QA comment and leaves CI's alone; post only after the user says yes. Screenshots stay local, so the comment is text.
