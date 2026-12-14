#!/usr/bin/env node

const { spawn, spawnSync } = require('child_process')
const net  = require('net')
const os   = require('os')
const path = require('path')
const fs   = require('fs')

const { openPath } = require('./open-path')
const { resolveBindHost, LOOPBACK } = require('./bind-host')
const { readBasePath } = require('./read-base-path')
const { demoDirs } = require('./demo-dirs')
const { resolvePathEnv } = require('./path-env')
const { isBundleOnDisk, readBundle, unpackBundle } = require('./session-bundle')

const PKG_DIR    = path.join(__dirname, '..')
const STANDALONE = path.join(PKG_DIR, '.next', 'standalone')
const SERVER_JS  = path.join(STANDALONE, 'server.js')
const SERVER_NODE_FLAGS = ['--disable-warning=ExperimentalWarning']
const SERVER_READY = /Local:|ready|started server|listening on/i

const O   = '\x1b[38;5;208m'
const O2  = '\x1b[38;5;214m'
const DIM = '\x1b[2m'
const B   = '\x1b[1m'
const R   = '\x1b[0m'

const SHOW_CURSOR              = '\x1b[?25h'
const DISABLE_BRACKETED_PASTE  = '\x1b[?2004l'
const DISABLE_MOUSE_TRACKING   = '\x1b[?1000l'
const DISABLE_SGR_MOUSE_FORMAT = '\x1b[?1006l'

function terminalHyperlink(text, url) {
  return `\x1b]8;;${url}\x1b\\${text}\x1b]8;;\x1b\\`
}

function printBanner(env) {
  const art = [
    `${O}${B} ██████╗ ██████╗     ████████╗ █████╗ ██████╗${R}`,
    `${O}${B}██╔════╝██╔════╝     ╚══██╔══╝██╔══██╗██╔══██╗${R}`,
    `${O2}${B}██║     ██║             ██║   ███████║██████╔╝${R}`,
    `${O2}${B}██║     ██║             ██║   ██╔══██║██╔═══╝${R}`,
    `${O}${B}╚██████╗╚██████╗        ██║   ██║  ██║██║${R}`,
    `${O}${B} ╚═════╝ ╚═════╝        ╚═╝   ╚═╝  ╚═╝╚═╝${R}`,
  ]

  const author   = terminalHyperlink(`${O2}Arindam${R}`, 'https://github.com/Arindam200')
  const upstream = terminalHyperlink(`${O2}cc-lens${R}`, 'https://github.com/Arindam200/cc-lens')

  console.log()
  art.forEach((line) => console.log('  ' + line))
  console.log()
  const configDir = env.CLAUDE_CONFIG_DIR ?? path.join(os.homedir(), '.claude')
  console.log(`  ${B}${O}Claude Code Lens${R} ${DIM}(cc-tap)${R}   ${DIM}—  your ~/.claude/ at a glance${R}`)
  console.log(`  ${DIM}Theodo fork of ${R}${upstream}${DIM} · originally made with ♥ by ${R}${author}`)
  console.log()
  if (env.CC_TAP_BUNDLE) {
    console.log(`  ${B}${O}● SHARED SESSION${R}  ${DIM}— a redacted bundle. Your real ~/.claude/ is not read.${R}`)
    console.log(`  ${DIM}Run ${R}${O2}npx cc-tap${R}${DIM} (no --open) to see your own data.${R}`)
  } else if (env.CC_LENS_DEMO) {
    console.log(`  ${B}${O}● DEMO MODE${R}  ${DIM}— fictional sample data. Your real ~/.claude/ is not read.${R}`)
    console.log(`  ${DIM}Run ${R}${O2}npx cc-tap${R}${DIM} (no --demo) to see your own data.${R}`)
  } else {
    console.log(`  ${DIM}Config dir:${R}  ${O2}${configDir}${R}`)
    if (env.CLAUDE_CONFIG_DIR) {
      console.log(`  ${DIM}             (from CLAUDE_CONFIG_DIR)${R}`)
    }
  }
  console.log()
}

function findFreePort(port = 3000, host = LOOPBACK) {
  return new Promise((resolve) => {
    const server = net.createServer()
    server.unref()
    server.on('error', () => resolve(findFreePort(port + 1, host)))
    server.listen(port, host, () => server.close(() => resolve(port)))
  })
}

function readVersion() {
  try {
    return require(path.join(PKG_DIR, 'package.json')).version
  } catch {
    return 'unknown'
  }
}

function printHelp() {
  console.log(`
  ${B}${O}cc-tap${R}  ${DIM}—  your ~/.claude/ at a glance${R}

  ${B}Usage${R}
    cc-tap [options]
    cc-tap --demo [options]
    cc-tap wrapped [options]
    cc-tap push --to <hub-url> --name <your-name> [options]
    cc-tap digest [--days <n>] [--team]

  ${B}Commands${R}
    wrapped         Open straight on your year in review: a story of your
                    Claude Code year that ends on a card you can share.
    push            Send this machine's stats to a team hub.
    digest          Print a summary of recent usage and spend in the terminal;
                    add --team for the whole team.

  ${B}Options${R}
    --demo          Launch with a fictional sample dataset instead of your
                    real ~/.claude/. Nothing private is read. Great for trying
                    cc-tap before you have history, or for screenshots/demos.
    --open <path>   Open the browser on that app path instead of the overview,
                    e.g. ${O2}/sessions/<id>${R}.
    --open <bundle> Open a session bundle a colleague exported with the Share
                    button of a session page: the ${O2}.zip${R}, the folder it unpacks
                    to, or an older ${O2}.cctap${R} file. Only the bundle is shown;
                    your own ~/.claude/ is not read.
    --host <host>   Address to bind (default ${O2}127.0.0.1${R}, loopback only).
                    Set ${O2}0.0.0.0${R} to expose on your LAN. Env: ${O2}CC_LENS_HOST${R}.
    --port <port>   Port to listen on (default ${O2}3000${R}; auto-increments if
                    taken). Env: ${O2}PORT${R}.
    --help, -h      Show this help and exit.
    --version, -v   Print the version and exit.

  ${B}Note${R}
    ${DIM}The dashboard serves your private Claude Code history, so it binds to
    loopback by default. Override the host only if you understand the exposure.${R}
`)
}

function prepareDemoData() {
  const dirs = demoDirs(process.env)
  try {
    const { generate } = require('./generate-sample.js')
    generate(dirs.CLAUDE_CONFIG_DIR, { days: 90, seed: 42 })
  } catch (err) {
    console.error(`  ${O}✗${R}  Could not build the demo dataset: ${err?.message ?? err}`)
    process.exit(1)
  }
  return dirs
}

function browserOpenerCommand(url) {
  if (process.platform === 'darwin') return ['open', [url]]
  if (process.platform === 'win32')  return ['rundll32', ['url.dll,FileProtocolHandler', url]]
  return ['xdg-open', [url]]
}

/** Unpack a session bundle into a throwaway config dir, removed on exit.
 *  Returns the dir, the checked bundle and the page to land on. */
function prepareBundle(target) {
  let dir
  try {
    const bundle = readBundle(target)
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-tap-bundle-'))
    const landing = unpackBundle(bundle, path.join(dir, '.claude'))
    return { dir, landing, bundle }
  } catch (err) {
    if (dir) fs.rmSync(dir, { recursive: true, force: true })
    console.error(`  ${O}✗${R}  Could not open ${target}: ${err?.message ?? err}`)
    process.exit(1)
  }
}

/** A bundle wins over --demo and over a demo flag inherited from the shell */
function sharedSessionEnv(dir) {
  const env = { ...process.env, CLAUDE_CONFIG_DIR: path.join(dir, '.claude'), CC_TAP_BUNDLE: '1' }
  delete env.CC_LENS_DEMO
  return env
}

function openBrowser(url) {
  const [command, commandArgs] = browserOpenerCommand(url)
  const opener = spawn(command, commandArgs, { stdio: 'ignore', detached: true })
  opener.on('error', () => console.log(`  ${O}!${R}  Could not open a browser; visit ${B}${url}${R} yourself.`))
  opener.unref()
}

function parseArgs(argv) {
  const args = { _: [] }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a.startsWith('--')) {
      const key = a.slice(2)
      const next = argv[i + 1]
      if (next !== undefined && !next.startsWith('--')) { args[key] = next; i++ }
      else args[key] = true
    } else {
      args._.push(a)
    }
  }
  return args
}

function requireStandaloneBuild() {
  if (!fs.existsSync(SERVER_JS)) {
    console.error(`  ${O}✗${R}  Standalone build not found at ${SERVER_JS}`)
    console.error(`     If you're running from a cloned repo, run ${B}npm run build:dist${R} first.`)
    process.exit(1)
  }
}

function spawnServer({ env, port, hostname, stdin }) {
  return spawn(process.execPath, [...SERVER_NODE_FLAGS, SERVER_JS], {
    cwd: path.dirname(SERVER_JS),
    stdio: [stdin, 'pipe', 'pipe'],
    env: { ...env, PORT: String(port), HOSTNAME: hostname, CC_TAP_BIND_HOST: hostname, NODE_ENV: 'production' },
  })
}

async function startSilentServer() {
  const port = await findFreePort(49500)
  const child = spawnServer({ env: process.env, port, hostname: LOOPBACK, stdin: 'ignore' })
  const url = `http://${LOOPBACK}:${port}${readBasePath(STANDALONE)}`
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('server did not start within 30s')), 30_000)
    function check(d) {
      if (SERVER_READY.test(d.toString())) {
        clearTimeout(timer)
        resolve()
      }
    }
    child.stdout.on('data', check)
    child.stderr.on('data', check)
    child.on('exit', (code) => { clearTimeout(timer); reject(new Error(`server exited early (code ${code})`)) })
  })
  return { child, url }
}

async function fetchWithTimeout(url, options = {}, timeoutMs = 120_000) {
  try {
    return await fetch(url, { ...options, signal: AbortSignal.timeout(timeoutMs) })
  } catch (err) {
    if (err && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      throw new Error(`request to ${url} timed out after ${Math.round(timeoutMs / 1000)}s`)
    }
    throw new Error(`request to ${url} failed: ${err?.message ?? err}`)
  }
}

async function runPush(args) {
  printBanner(process.env)
  requireStandaloneBuild()

  const to = args.to
  const name = args.name
  if (!to || !name || typeof to !== 'string' || typeof name !== 'string') {
    console.error(`  ${O}✗${R}  Usage: ${B}cc-tap push --to <hub-url> --name <your-name>${R}`)
    console.error(`     Optional: ${DIM}--email <email> --machine <label> --titles --token <shared-token>${R}`)
    process.exit(1)
  }
  const token = (typeof args.token === 'string' && args.token) || process.env.CC_LENS_TEAM_TOKEN

  console.log(`  ${DIM}Reading ~/.claude and building a redacted team export…${R}`)
  const { child, url } = await startSilentServer()
  try {
    const exportRes = await fetchWithTimeout(`${url}/api/export/team`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        memberName: name,
        ...(typeof args.email === 'string' ? { memberEmail: args.email } : {}),
        ...(typeof args.machine === 'string' ? { machine: args.machine } : {}),
        redaction: args.titles ? 'titles' : 'metrics',
      }),
    })
    if (!exportRes.ok) throw new Error(`local export failed (${exportRes.status}): ${await exportRes.text()}`)
    const payload = await exportRes.json()

    const hubUrl = to.replace(/\/$/, '')
    console.log(`  ${DIM}Pushing ${payload.sessions.length} sessions to${R} ${O2}${hubUrl}${R}`)
    const pushRes = await fetchWithTimeout(`${hubUrl}/api/team/push`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(payload),
    })
    if (!pushRes.ok) throw new Error(`hub rejected push (${pushRes.status}): ${await pushRes.text()}`)
    const result = await pushRes.json()
    console.log(`\n  ${O}✓${R}  Pushed ${B}${result.sessions}${R} sessions as ${B}${result.member}${R} (${result.stored_as})`)
    console.log(`  ${DIM}Redaction: ${args.titles ? 'titles (first prompts included)' : 'metrics only'}${R}\n`)
  } finally {
    child.kill()
  }
}

async function runDigest(args) {
  printBanner(process.env)
  requireStandaloneBuild()

  const days = Number(args.days) >= 1 ? Math.floor(Number(args.days)) : 7
  const scope = args.team ? 'team' : 'local'

  console.log(`  ${DIM}Building ${scope} digest for the last ${days} days…${R}`)
  const { child, url } = await startSilentServer()
  let digest
  try {
    const res = await fetchWithTimeout(`${url}/api/digest?days=${days}&scope=${scope}`)
    if (!res.ok) throw new Error(`digest failed (${res.status}): ${await res.text()}`)
    digest = await res.json()
  } finally {
    child.kill()
  }

  const usd = (n) => `$${n < 10 && n > 0 ? n.toFixed(2) : Math.round(n).toLocaleString()}`
  const row = (label, value) => console.log(`  ${DIM}${label.padEnd(14)}${R}${value}`)

  const deltaPct = digest.prev_cost > 0
    ? Math.round(((digest.total_cost - digest.prev_cost) / digest.prev_cost) * 100)
    : null
  const delta = deltaPct === null ? ''
    : deltaPct >= 0
      ? `   ${O}▲ ${deltaPct}%${R} ${DIM}vs prior ${digest.period_days} days${R}`
      : `   ${O2}▼ ${-deltaPct}%${R} ${DIM}vs prior ${digest.period_days} days${R}`

  console.log()
  console.log(`  ${B}${O}Claude Code digest${R}  ${DIM}—  last ${digest.period_days} days${scope === 'team' ? ' (team)' : ''}, since ${digest.since}${R}`)
  console.log()
  row('Spend', `${B}${usd(digest.total_cost)}${R}${delta}`)
  row('Sessions', `${digest.sessions}`)
  if (typeof digest.cache_hit_rate === 'number') {
    row('Cache hits', `${Math.round(digest.cache_hit_rate * 100)}%`)
  }
  if (digest.top.length > 0) {
    const label = scope === 'team' ? 'Top members' : 'Top projects'
    row(label, digest.top.map((t) => `${t.name} ${DIM}(${usd(t.cost)})${R}`).join(', '))
  }
  if (digest.potential_monthly_savings > 1) {
    row('Savings', `~${usd(digest.potential_monthly_savings)}/mo potential ${DIM}— see the Insights page${R}`)
  }
  if (digest.budget) {
    const pct = Math.round((digest.budget.month_to_date_cost / digest.budget.monthly_budget_usd) * 100)
    row('Budget', `${usd(digest.budget.month_to_date_cost)} of ${usd(digest.budget.monthly_budget_usd)} used ${DIM}(${pct}%)${R}`)
  }
  for (const a of digest.anomalies ?? []) {
    console.log(`  ${O}⚠${R}  Spend spike on ${B}${a.date}${R}: ${usd(a.cost)} vs ${usd(a.baseline)} daily median`)
  }
  console.log()
}

async function main() {
  const argv = process.argv.slice(2)
  if (argv.includes('--help') || argv.includes('-h')) { printHelp(); return }
  if (argv.includes('--version') || argv.includes('-v')) { console.log(readVersion()); return }

  const args = parseArgs(argv)
  process.env = resolvePathEnv(process.env, process.cwd())
  if (args._[0] === 'push') {
    await runPush(args)
    return
  }
  if (args._[0] === 'digest') {
    await runDigest(args)
    return
  }

  const shared = isBundleOnDisk(args.open) ? prepareBundle(args.open) : null
  const serverEnv = shared ? sharedSessionEnv(shared.dir)
    : args.demo ? { ...process.env, ...prepareDemoData(), CC_LENS_DEMO: '1' }
    : process.env

  printBanner(serverEnv)
  requireStandaloneBuild()

  const hostname = resolveBindHost(args, process.env)
  const port     = await findFreePort(Number(args.port ?? process.env.PORT) || 3000, hostname)
  const url      = `http://${hostname === '0.0.0.0' ? 'localhost' : hostname}:${port}${readBasePath(STANDALONE)}`
  const landing  = shared ? shared.landing : openPath(args.open) || (args._[0] === 'wrapped' ? '/wrapped' : '')
  if (shared) {
    const { bundle } = shared
    const what = [bundle.title || bundle.project, bundle.exportedAt && `exported ${bundle.exportedAt.slice(0, 10)}`].filter(Boolean).join(', ')
    console.log(`  ${DIM}Session:${R}     ${O2}${bundle.sessionId}${R}${what ? `  ${DIM}(${what})${R}` : ''}`)
  }
  if (args.open && !landing) console.log(`  ${O}!${R}  Ignoring --open ${String(args.open)}: not a session bundle on disk nor a plain app path (e.g. /sessions/<id>).`)

  console.log(`  ${DIM}Starting server on${R} ${O2}${B}${url}${R}`)
  console.log(`  ${DIM}Inspector proxy is launched on demand from the dashboard.${R}\n`)

  const child = spawnServer({ env: serverEnv, port, hostname, stdin: process.platform === 'win32' ? 'ignore' : 'inherit' })

  let opened = false
  function checkReady(text) {
    if (!opened && SERVER_READY.test(text)) {
      opened = true
      console.log(`\n  ${O}✓${R}  Opening ${B}${url}${landing}${R} in your browser…\n`)
      openBrowser(`${url}${landing}`)
    }
  }

  child.stdout.on('data', (d) => { process.stdout.write(d); checkReady(d.toString()) })
  child.stderr.on('data', (d) => { process.stderr.write(d); checkReady(d.toString()) })

  function restoreTerminal() {
    try { if (process.stdin.isTTY) process.stdin.setRawMode(false) } catch {}
    try { if (process.stdout.isTTY) process.stdout.write(SHOW_CURSOR + DISABLE_BRACKETED_PASTE + DISABLE_MOUSE_TRACKING + DISABLE_SGR_MOUSE_FORMAT) } catch {}
    try { spawnSync('stty', ['sane'], { stdio: 'inherit' }) } catch {}
  }

  let signalForwarded = false
  function forwardSignal(signal) {
    if (signalForwarded) return
    signalForwarded = true
    try { child.kill(signal) } catch {}
  }

  child.on('exit', (code) => {
    restoreTerminal()
    // The unpacked bundle is someone else's session: do not leave it behind
    if (shared) { try { fs.rmSync(shared.dir, { recursive: true, force: true }) } catch {} }
    process.exit(code ?? 0)
  })

  process.on('SIGINT',  () => forwardSignal('SIGINT'))
  process.on('SIGTERM', () => forwardSignal('SIGTERM'))
}

main().catch((err) => { console.error(err); process.exit(1) })
