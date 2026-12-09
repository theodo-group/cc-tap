#!/usr/bin/env bash
set -euo pipefail

repo="$1" number="$2" marker="$3" body_file="$4"
author="${COMMENT_AUTHOR:-github-actions[bot]}"
tagged="$(mktemp)"
{ echo "<!-- $marker -->"; cat "$body_file"; } > "$tagged"

id=$(gh api "repos/$repo/issues/$number/comments" --paginate \
  -q ".[] | select(.user.login == \"$author\" and (.body | startswith(\"<!-- $marker -->\"))) | .id" | tail -n 1)

if [ -n "$id" ]; then
  gh api -X PATCH "repos/$repo/issues/comments/$id" -F "body=@$tagged" --silent
else
  gh api "repos/$repo/issues/$number/comments" -F "body=@$tagged" --silent
fi
