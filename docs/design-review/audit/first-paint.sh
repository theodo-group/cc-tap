#!/usr/bin/env bash
set -euo pipefail

base="${1:?usage: first-paint.sh <base-url> <route> <out.png>}"
route="${2:?}"
out="${3:?}"
here="$(cd "$(dirname "$0")" && pwd)"
session="first-paint-$$"

agent-browser --session "$session" --init-script "$here/init-light.js" open >/dev/null
agent-browser --session "$session" set viewport 1440 900 >/dev/null
agent-browser --session "$session" network route "**/*.js" --abort >/dev/null
agent-browser --session "$session" open "$base$route" >/dev/null
agent-browser --session "$session" screenshot "$out" >/dev/null
agent-browser --session "$session" eval "JSON.stringify({ dark: document.documentElement.classList.contains('dark'), hydrated: !!window.next, log: JSON.parse(sessionStorage.getItem('__themeLog') || '[]').map(e => e.why + ':' + (e.dark ? 'dark' : 'light')) })"
agent-browser --session "$session" close >/dev/null
