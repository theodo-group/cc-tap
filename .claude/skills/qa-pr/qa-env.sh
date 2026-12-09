#!/usr/bin/env bash
set -euo pipefail

ROOT=$(git rev-parse --show-toplevel)
QA_ROOT=/tmp/cc-tap-qa
QA_IMAGE=node:24

up() {
  local target="" base_path="" docker=""
  while [ $# -gt 0 ]; do
    case "$1" in
      --base-path) base_path="$2"; shift 2 ;;
      --docker) docker=1; shift ;;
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
  echo "QA_DIR=$dir"

  git -C "$ROOT" worktree add -q --detach "$dir/repo" "$ref"
  if [ -z "$target" ]; then
    git -C "$ROOT" diff HEAD --binary | git -C "$dir/repo" apply --allow-empty
    git -C "$ROOT" ls-files --others --exclude-standard -z | rsync -a --from0 --files-from=- "$ROOT/" "$dir/repo/"
  fi

  local port
  port=$(node -e "const s=require('net').createServer();s.listen(0,'127.0.0.1',()=>{console.log(s.address().port);s.close()})")
  echo "$port" > "$dir/port"

  if [ -n "$docker" ]; then
    mkdir -p "$dir/demo" "$HOME/.npm"
    docker run -d --name "qa-$slug" --user "$(id -u):$(id -g)" \
      -v "$dir/repo:/app" -v "$dir/demo:/demo" -v "$HOME/.npm:/npm-cache" -w /app \
      -e HOME=/tmp -e npm_config_cache=/npm-cache \
      -e CLAUDE_CONFIG_DIR=/demo/.claude -e CC_LENS_CONFIG_DIR=/demo/state -e CC_LENS_DEMO=1 \
      -e CC_TAP_BASE_PATH="$base_path" \
      -p "127.0.0.1:$port:3000" "$QA_IMAGE" sh -c '
        npm ci --ignore-scripts --no-audit --no-fund > /demo/install.log 2>&1 &&
        env -u CLAUDE_CONFIG_DIR node bin/generate-sample.js --out /demo/.claude --days 90 --seed 42 > /dev/null &&
        exec npx next dev --webpack -H 0.0.0.0 -p 3000' > "$dir/container"
  else
    if cmp -s "$ROOT/package-lock.json" "$dir/repo/package-lock.json" && [ -d "$ROOT/node_modules" ]; then
      ln -s "$ROOT/node_modules" "$dir/repo/node_modules"
    else
      (cd "$dir/repo" && npm ci --ignore-scripts --silent --no-audit --no-fund) > "$dir/install.log" 2>&1
    fi
    node "$dir/repo/bin/generate-sample.js" --out "$dir/demo/.claude" --days 90 --seed 42 > /dev/null
    (
      cd "$dir/repo"
      for v in $(compgen -e | grep -E '^(CC_LENS_|CC_TAP_)'); do unset "$v"; done
      CLAUDE_CONFIG_DIR="$dir/demo/.claude" CC_LENS_CONFIG_DIR="$dir/demo/state" CC_LENS_DEMO=1 CC_TAP_BASE_PATH="$base_path" \
        nohup npx next dev --webpack -H 127.0.0.1 -p "$port" > "$dir/dev.log" 2>&1 &
      echo $! > "$dir/server.pid"
    )
  fi

  local url="http://127.0.0.1:$port$base_path"
  for _ in $(seq 1 180); do
    curl -sf -o /dev/null "$url/" && break
    sleep 2
  done
  [ -f "$dir/container" ] && docker logs "$(cat "$dir/container")" > "$dir/dev.log" 2>&1
  curl -sf -o /dev/null "$url/" || { echo "server did not come up; see $dir/dev.log" >&2; exit 1; }

  echo "URL=$url"
  echo "REF=$(git -C "$dir/repo" rev-parse --short HEAD)$([ -z "$target" ] && echo ' + working tree')"
}

down() {
  local dir="${1:?QA_DIR required}"
  if [ -f "$dir/server.pid" ]; then
    pkill -P "$(cat "$dir/server.pid")" 2>/dev/null || true
    kill "$(cat "$dir/server.pid")" 2>/dev/null || true
  fi
  if [ -f "$dir/container" ]; then
    docker logs "$(cat "$dir/container")" > "$dir/dev.log" 2>&1 || true
    docker rm -f "$(cat "$dir/container")" > /dev/null 2>&1 || true
  fi
  [ -f "$dir/port" ] && pkill -f "next dev --webpack -H 127.0.0.1 -p $(cat "$dir/port")( |$)" 2>/dev/null || true
  agent-browser --session "qa-$(basename "$dir")" close > /dev/null 2>&1 || true
  [ -d "$dir/repo" ] && git -C "$ROOT" worktree remove --force "$dir/repo"
  [ -f "$dir/demo/install.log" ] && mv "$dir/demo/install.log" "$dir/install.log"
  rm -rf "$dir/demo" "$dir/server.pid" "$dir/port" "$dir/container"
}

cmd="${1:-}"; shift || true
case "$cmd" in
  up) up "$@" ;;
  down) down "$@" ;;
  *) echo "usage: qa-env.sh up [<pr>|<ref>] [--base-path /x] [--docker] | down <QA_DIR>" >&2; exit 2 ;;
esac
