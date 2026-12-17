#!/usr/bin/env node

import { spawn, spawnSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const tarball = process.argv[2] && path.resolve(process.argv[2])
if (!tarball || !fs.existsSync(tarball)) {
  console.error('Usage: node scripts/smoke-test.mjs <path-to-tarball>')
  process.exit(2)
}

const PORT = Number(process.env.SMOKE_PORT) || 4319
const TIMEOUT_MS = 60_000
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-tap-smoke-'))
const home = path.join(work, 'home')
const browserOpenerStubs = path.join(work, 'stubs')
fs.mkdirSync(home)
fs.mkdirSync(browserOpenerStubs)

for (const name of ['open', 'xdg-open']) {
  fs.writeFileSync(path.join(browserOpenerStubs, name), '#!/bin/sh\nexit 0\n', { mode: 0o755 })
}

const install = spawnSync('npm', ['install', '--no-audit', '--no-fund', '--silent', tarball], {
  cwd: work, stdio: 'inherit', shell: process.platform === 'win32',
})
if (install.status !== 0) fail('npm install of the tarball failed')

const cli = path.join(work, 'node_modules', 'cc-tap', 'bin', 'cli.js')
const env = {
  ...process.env,
  HOME: home,
  USERPROFILE: home,
  PATH: `${browserOpenerStubs}${path.delimiter}${process.env.PATH}`,
}
delete env.CLAUDE_CONFIG_DIR
delete env.CC_TAP_BASE_PATH

let output = ''
const child = spawn(process.execPath, [cli, '--demo', '--port', String(PORT)], {
  cwd: work, env, stdio: ['ignore', 'pipe', 'pipe'],
})
child.stdout.on('data', (d) => { output += d })
child.stderr.on('data', (d) => { output += d })
child.on('exit', (code) => { if (!done) fail(`cc-tap exited early with code ${code}`) })

let done = false
const base = `http://127.0.0.1:${PORT}`

async function get(route) {
  const res = await fetch(base + route, { signal: AbortSignal.timeout(10_000) })
  return { status: res.status, body: await res.text() }
}

async function waitForServer() {
  const deadline = Date.now() + TIMEOUT_MS
  while (Date.now() < deadline) {
    try { if ((await get('/')).status === 200) return } catch {}
    await new Promise((r) => setTimeout(r, 500))
  }
  fail(`no answer on ${base} after ${TIMEOUT_MS / 1000}s`)
}

function finish(code) {
  done = true
  try { child.kill('SIGTERM') } catch {}
  try { fs.rmSync(work, { recursive: true, force: true }) } catch {}
  process.exit(code)
}

function fail(message) {
  console.error(`smoke test failed: ${message}`)
  if (output) console.error(`--- cc-tap output ---\n${output.slice(-4000)}`)
  finish(1)
}

await waitForServer()

const page = await get('/')
if (!/<html/i.test(page.body)) fail('/ did not return an HTML page')

const sessions = await get('/api/sessions')
if (sessions.status !== 200) fail(`/api/sessions returned ${sessions.status}`)
let list
try {
  const json = JSON.parse(sessions.body)
  list = Array.isArray(json) ? json : json.sessions
} catch { fail('/api/sessions did not return JSON') }
const count = list?.length
if (!count) fail('/api/sessions returned no demo session')

const replay = await get(`/api/sessions/${list[0].session_id}/replay`)
if (replay.status !== 200) fail(`the session replay returned ${replay.status}`)
try { JSON.parse(replay.body) } catch { fail('the session replay did not return JSON') }

console.log(`smoke test passed: dashboard up on ${base}, ${count} demo sessions and a replay served`)
finish(0)
