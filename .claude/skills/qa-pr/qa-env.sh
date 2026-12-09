#!/usr/bin/env bash
# Boots the app under test on fictional demo data and its own state dir, in a throwaway
# worktree, so it never touches ~/.claude or ~/.cc-lens, never inherits the caller's
# CC_LENS_* settings, and never collides with a `next dev` already running in the checkout.
#
#   qa-env.sh up [<pr-number>|<ref>] [--base-path /qa]   prints QA_DIR, URL, REF
#   qa-env.sh down <QA_DIR>
set -euo pipefail

ROOT=$(git rev-parse --show-toplevel)
QA_ROOT=/tmp/cc-tap-qa

up() {
  local target="" base_path=""
  while [ $# -gt 0 ]; do
    case "$1" in
      --base-path) base_path="$2"; shift 2 ;;
      *) target="$1"; shift ;;
    esac
  done

  local slug ref
  if [ -z "$target" ]; then
    slug="wt-$(git -C "$ROOT" branch --show-current | tr '/' '-')"
    ref=HEAD
  elif [[ "$target" =~ ^[0-9]+$ ]]; then
    slug="pr-$target"
    git -C "$ROOT" fetch -q origin "pull/$target/head"
    ref=$(git -C "$ROOT" rev-parse FETCH_HEAD)
  else
    slug="ref-$(echo "$target" | tr '/' '-')"
    git -C "$ROOT" fetch -q origin "$target" 2>/dev/null || true
    ref=$(git -C "$ROOT" rev-parse --verify -q "origin/$target" || git -C "$ROOT" rev-parse --verify "$target")
  fi

  local dir="$QA_ROOT/$slug"
  [ -d "$dir/repo" ] && down "$dir"
  mkdir -p "$dir/screenshots" "$dir/videos"

  git -C "$ROOT" worktree add -q --detach "$dir/repo" "$ref"
  if [ -z "$target" ]; then
    git -C "$ROOT" diff HEAD --binary | git -C "$dir/repo" apply --allow-empty
    git -C "$ROOT" ls-files --others --exclude-standard -z | rsync -a --from0 --files-from=- "$ROOT/" "$dir/repo/"
  fi

  if cmp -s "$ROOT/package-lock.json" "$dir/repo/package-lock.json" && [ -d "$ROOT/node_modules" ]; then
    ln -s "$ROOT/node_modules" "$dir/repo/node_modules"
  else
    (cd "$dir/repo" && npm ci --silent --no-audit --no-fund) > "$dir/install.log" 2>&1
  fi

  node "$dir/repo/bin/generate-sample.js" --out "$dir/demo/.claude" --days 90 --seed 42 > /dev/null

  local port
  port=$(node -e "const s=require('net').createServer();s.listen(0,'127.0.0.1',()=>{console.log(s.address().port);s.close()})")
  (
    cd "$dir/repo"
    for v in $(compgen -e | grep -E '^(CC_LENS_|CC_TAP_)'); do unset "$v"; done
    CLAUDE_CONFIG_DIR="$dir/demo/.claude" CC_LENS_CONFIG_DIR="$dir/demo/state" CC_LENS_DEMO=1 CC_TAP_BASE_PATH="$base_path" \
      nohup npx next dev --webpack -H 127.0.0.1 -p "$port" > "$dir/dev.log" 2>&1 &
    echo $! > "$dir/server.pid"
  )
  echo "$port" > "$dir/port"

  local url="http://127.0.0.1:$port$base_path"
  for _ in $(seq 1 90); do
    curl -sf -o /dev/null "$url/" && break
    sleep 2
  done
  curl -sf -o /dev/null "$url/" || { echo "server did not come up; see $dir/dev.log" >&2; exit 1; }

  echo "QA_DIR=$dir"
  echo "URL=$url"
  echo "REF=$(git -C "$dir/repo" rev-parse --short HEAD)$([ -z "$target" ] && echo ' + working tree')"
}

down() {
  local dir="${1:?QA_DIR required}"
  [ -f "$dir/server.pid" ] && pkill -P "$(cat "$dir/server.pid")" 2>/dev/null; kill "$(cat "$dir/server.pid" 2>/dev/null)" 2>/dev/null || true
  [ -f "$dir/port" ] && pkill -f "next dev --webpack -H 127.0.0.1 -p $(cat "$dir/port")( |$)" 2>/dev/null || true
  agent-browser --session "qa-$(basename "$dir")" close > /dev/null 2>&1 || true
  [ -d "$dir/repo" ] && git -C "$ROOT" worktree remove --force "$dir/repo"
  rm -rf "$dir/demo" "$dir/server.pid" "$dir/port"
}

cmd="${1:-}"; shift || true
case "$cmd" in
  up) up "$@" ;;
  down) down "$@" ;;
  *) echo "usage: qa-env.sh up [<pr>|<ref>] [--base-path /x] | down <QA_DIR>" >&2; exit 2 ;;
esac
