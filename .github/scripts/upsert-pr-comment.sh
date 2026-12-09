#!/usr/bin/env bash
# Posts one PR comment per marker and edits it on later runs, so workflows that
# comment as the same bot never overwrite each other's comment.
#
#   upsert-pr-comment.sh <repo> <pr-number> <marker> <body-file>
set -euo pipefail

repo="$1" number="$2" marker="$3" body_file="$4"
tagged="$(mktemp)"
{ echo "<!-- $marker -->"; cat "$body_file"; } > "$tagged"

id=$(gh api "repos/$repo/issues/$number/comments" --paginate \
  -q ".[] | select(.body | startswith(\"<!-- $marker -->\")) | .id" | tail -n 1)

if [ -n "$id" ]; then
  gh api -X PATCH "repos/$repo/issues/comments/$id" -F "body=@$tagged" --silent
else
  gh api "repos/$repo/issues/$number/comments" -F "body=@$tagged" --silent
fi
