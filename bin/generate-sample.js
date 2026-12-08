#!/usr/bin/env node

const fs = require('fs')
const path = require('path')
const os = require('os')
const { enrichSessions, writeSessionFiles, FALLBACK_PRICED_MODEL } = require('./sample-agents')

function parseArgs(argv) {
  const a = { _: [] }
  for (let i = 0; i < argv.length; i++) {
    const t = argv[i]
    if (t.startsWith('--')) {
      const k = t.slice(2)
      const n = argv[i + 1]
      if (n !== undefined && !n.startsWith('--')) { a[k] = n; i++ } else a[k] = true
    } else a._.push(t)
  }
  return a
}

function mulberry32(seed) {
  let s = seed >>> 0
  return function () {
    s |= 0; s = (s + 0x6D2B79F5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const MODELS = [
  'claude-opus-4-8-20260115',
  'claude-sonnet-4-6-20251101',
  'claude-haiku-4-5-20251001',
]
const SAMPLE_PRICING_PER_MTOK = {
  'claude-opus-4-8':   { input: 5, output: 25, cacheWrite: 6.25, cacheRead: 0.5 },
  'claude-sonnet-4-6': { input: 3, output: 15, cacheWrite: 3.75, cacheRead: 0.3 },
  'claude-haiku-4-5':  { input: 1, output: 5,  cacheWrite: 1.25, cacheRead: 0.1 },
  'claude-opus-5':     { input: 5, output: 25, cacheWrite: 6.25, cacheRead: 0.5 },
}

function samplePricingFor(model) {
  const key = Object.keys(SAMPLE_PRICING_PER_MTOK).find((k) => model.startsWith(k))
  return SAMPLE_PRICING_PER_MTOK[key ?? 'claude-opus-4-8']
}

const VERSIONS = ['2.1.62', '2.1.59', '2.1.55', '2.1.52']
const BRANCHES = ['main', 'feat/auth', 'fix/checkout', 'feat/dashboard', 'chore/deps', 'feat/api-v2']

const PROJECTS = [
  { slug: '-Users-devon-code-acme-web',        path: '/Users/devon/code/acme-web',        name: 'acme-web',        langs: ['TypeScript', 'CSS'] },
  { slug: '-Users-devon-code-payments-api',    path: '/Users/devon/code/payments-api',    name: 'payments-api',    langs: ['Go', 'SQL'] },
  { slug: '-Users-devon-code-ml-pipeline',     path: '/Users/devon/code/ml-pipeline',     name: 'ml-pipeline',     langs: ['Python', 'YAML'] },
  { slug: '-Users-devon-code-mobile-app',      path: '/Users/devon/code/mobile-app',      name: 'mobile-app',      langs: ['TypeScript', 'Swift'] },
  { slug: '-Users-devon-code-infra-terraform', path: '/Users/devon/code/infra-terraform', name: 'infra-terraform', langs: ['HCL', 'Shell'] },
]

const SLUGS = [
  'luminous-napping-squid', 'joyful-bouncing-alpaca', 'crimson-wandering-otter',
  'gentle-humming-finch', 'electric-dozing-lynx', 'amber-drifting-heron',
  'quiet-spinning-moth', 'brave-floating-koi', 'velvet-roaming-stag',
  'cobalt-singing-wren', 'sunny-tumbling-fox', 'misty-gliding-tern',
]

const PROMPTS = [
  'add optimistic updates to the cart so the UI feels instant',
  'the checkout flow throws a 500 on empty carts, find and fix the root cause',
  'refactor the auth middleware to use the new session helper',
  'write integration tests for the payments webhook handler',
  'why is the dashboard query so slow? profile it and propose a fix',
  'migrate the user table to add a soft-delete column without downtime',
  'set up a GitHub Action that runs lint, typecheck and tests on every PR',
  'the mobile build fails on CI but works locally, figure out why',
  'add rate limiting to the public API endpoints',
  'generate a wrapped-style summary card component from this design',
  'clean up the dead code flagged by the linter across the repo',
  'document the deployment process in a runbook',
  'add dark mode support across the settings page',
  'the terraform plan wants to recreate the database, stop it from doing that',
  'batch the N+1 queries in the project list endpoint',
]

const TITLES = [
  'Fix 500 on empty cart checkout', 'Optimistic cart updates', 'Auth middleware refactor',
  'Payments webhook tests', 'Slow dashboard query profiling', 'Soft-delete migration',
  'CI pipeline setup', 'Mobile CI build failure', 'API rate limiting',
  'Wrapped card component', 'Repo-wide dead code cleanup', 'Deployment runbook',
  'Settings dark mode', 'Terraform DB recreate fix', 'N+1 query batching',
]

const TOOLS = ['Read', 'Edit', 'Write', 'Bash', 'Grep', 'Glob', 'MultiEdit']
const MCP_TOOLS = ['mcp__github__create_pr', 'mcp__postgres__run_query', 'mcp__sentry__list_issues']
const SKILLS = ['code-review', 'investigate', 'browse', 'ship', 'qa']

const ASSISTANT_TEXT = [
  "I'll start by reading the relevant files to understand the current behavior.",
  "Found it. The handler assumes a non-empty items array. Let me add a guard and a test.",
  "Profiling shows the query runs once per row. I'll batch it into a single fetch.",
  "Here's the plan: add the column nullable, backfill, then flip the constraint.",
  "Tests pass. The fix is scoped to the webhook handler and doesn't touch routing.",
  "I've wired up the action with caching so cold installs don't dominate the run time.",
  "That recreate is triggered by a changed default. Pinning it keeps the DB in place.",
]

function pick(rand, arr) { return arr[Math.floor(rand() * arr.length)] }
function intBetween(rand, lo, hi) { return Math.floor(lo + rand() * (hi - lo + 1)) }
function uuid(rand) {
  const hex = '0123456789abcdef'
  let out = ''
  for (let i = 0; i < 32; i++) {
    if (i === 8 || i === 12 || i === 16 || i === 20) out += '-'
    out += hex[Math.floor(rand() * 16)]
  }
  return out
}
function sampleRng(rand) {
  const hex = (n) => Array.from({ length: n }, () => '0123456789abcdef'[Math.floor(rand() * 16)]).join('')
  return {
    rand,
    hex,
    int: (lo, hi) => intBetween(rand, lo, hi),
    pick: (arr) => pick(rand, arr),
    chance: (p) => rand() < p,
    shuffle: (arr) => arr.map((x) => [rand(), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x),
    uuid: () => uuid(rand),
    toolu: () => `toolu_${hex(12)}`,
    agentId: () => `a${hex(16)}`,
  }
}
function rmrf(dir) { fs.rmSync(dir, { recursive: true, force: true }) }

const DEMO_MARKER = '.cc-tap-demo'
const DEMO_VERSION = '4'
const ACCOUNT_STUB = { oauthAccount: { organizationType: 'max20x' } }

function isDemoDir(dir) {
  return fs.existsSync(path.join(dir, DEMO_MARKER))
}

function isCurrentDemo(dir) {
  try { return fs.readFileSync(path.join(dir, DEMO_MARKER), 'utf8').trim() === DEMO_VERSION } catch { return false }
}

function isGeneratedDir(dir) {
  if (isDemoDir(dir)) return true
  // Datasets written before the marker existed carry exactly this stub
  try {
    return fs.readFileSync(path.join(dir, '.claude.json'), 'utf8') === JSON.stringify(ACCOUNT_STUB, null, 2) + '\n'
  } catch {
    return false
  }
}

function assertSafeOutDir(dir, env) {
  const resolved = path.resolve(dir)
  if (
    path.basename(resolved) !== '.claude' ||
    resolved === path.parse(resolved).root ||
    resolved === os.homedir()
  ) {
    throw new Error(`refusing to generate into ${resolved}: --out must point at a dir ending in ".claude"`)
  }
  const active = env.CLAUDE_CONFIG_DIR ? path.resolve(env.CLAUDE_CONFIG_DIR) : null
  if (resolved === path.join(os.homedir(), '.claude') || (resolved === active && !isDemoDir(resolved))) {
    throw new Error(`refusing to generate into ${resolved}: it holds your real Claude Code data`)
  }
  if (fs.existsSync(resolved) && fs.readdirSync(resolved).length > 0 && !isGeneratedDir(resolved)) {
    throw new Error(`refusing to generate into ${resolved}: it holds files this generator did not write`)
  }
}
function writeJSON(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, JSON.stringify(obj, null, 2) + '\n')
}

function buildSession(rand, { project, dayStart, sessionId, slug, version, branch, title }) {
  const lines = []
  const model = rand() < 0.55 ? MODELS[0] : rand() < 0.7 ? MODELS[1] : MODELS[2]
  const turns = intBetween(rand, 4, 16)
  let t = dayStart + intBetween(rand, 0, 6) * 3600_000 + intBetween(rand, 0, 59) * 60_000
  let parent = null
  const common = () => ({
    parentUuid: parent,
    isSidechain: false,
    cwd: project.path,
    sessionId,
    version,
    gitBranch: branch,
    slug,
  })
  const advance = () => { t += intBetween(rand, 20, 240) * 1000 }

  const firstPrompt = pick(rand, PROMPTS)
  const u0 = { ...common(), type: 'user', message: { role: 'user', content: firstPrompt }, uuid: uuid(rand), timestamp: new Date(t).toISOString() }
  lines.push(u0); parent = u0.uuid; advance()

  lines.push({ ...common(), type: 'ai-title', aiTitle: title, uuid: uuid(rand), timestamp: new Date(t).toISOString() })

  const useThinking = rand() < 0.4
  const useMcp = rand() < 0.35
  const useWeb = rand() < 0.2
  const useSkill = rand() < 0.45
  const willCompact = turns > 11 && rand() < 0.5

  for (let i = 0; i < turns; i++) {
    advance()
    const content = []
    if (useThinking && i === 0) content.push({ type: 'thinking', thinking: 'Let me reason about the failure mode before editing.', signature: 'demo' })
    content.push({ type: 'text', text: pick(rand, ASSISTANT_TEXT) })

    const toolCount = intBetween(rand, 0, 3)
    const toolCalls = []
    for (let k = 0; k < toolCount; k++) {
      let name = pick(rand, TOOLS)
      if (useMcp && k === 0 && rand() < 0.5) name = pick(rand, MCP_TOOLS)
      if (useWeb && k === 0 && rand() < 0.4) name = rand() < 0.5 ? 'WebSearch' : 'WebFetch'
      if (useSkill && i === 0 && k === 0) name = 'Skill'
      const input =
        name === 'Skill' ? { skill: pick(rand, SKILLS) } :
        name === 'Bash' ? { command: pick(rand, ['npm test', 'go build ./...', 'git status', 'npm run lint']) } :
        name === 'Read' || name === 'Edit' || name === 'Write' ? { file_path: `${project.path}/src/${pick(rand, ['index', 'handler', 'routes', 'db', 'utils'])}.${project.langs[0] === 'Go' ? 'go' : 'ts'}` } :
        name === 'Grep' || name === 'Glob' ? { pattern: pick(rand, ['TODO', 'function', 'export', 'import']) } :
        name === 'MultiEdit' ? { file_path: `${project.path}/README.md`, edits: [] } :
        {}
      const tu = { type: 'tool_use', id: `toolu_${uuid(rand).slice(0, 12)}`, name, input }
      content.push(tu)
      toolCalls.push(tu)
    }

    const base = model.startsWith('claude-opus') ? 1.0 : model.startsWith('claude-sonnet') ? 0.6 : 0.3
    const inputTokens = intBetween(rand, 200, 1200)
    const outputTokens = Math.round(intBetween(rand, 150, 900) * base)
    const cacheRead = intBetween(rand, 8000, 60000) + i * 3000
    const cacheWrite = i === 0 ? intBetween(rand, 4000, 20000) : intBetween(rand, 0, 4000)

    const a = {
      ...common(),
      type: 'assistant',
      message: {
        role: 'assistant',
        model,
        content,
        usage: {
          input_tokens: inputTokens,
          output_tokens: outputTokens,
          cache_read_input_tokens: cacheRead,
          cache_creation_input_tokens: cacheWrite,
          cache_creation: { ephemeral_5m_input_tokens: cacheWrite, ephemeral_1h_input_tokens: 0 },
          service_tier: 'standard',
        },
      },
      uuid: uuid(rand),
      timestamp: new Date(t).toISOString(),
    }
    lines.push(a); parent = a.uuid

    advance()
    lines.push({ ...common(), type: 'system', subtype: 'turn_duration', durationMs: intBetween(rand, 4000, 90000), uuid: uuid(rand), timestamp: new Date(t).toISOString() })

    if (toolCalls.length) {
      advance()
      const tr = {
        ...common(),
        type: 'user',
        message: {
          role: 'user',
          content: toolCalls.map((tc) => ({
            type: 'tool_result',
            tool_use_id: tc.id,
            content: rand() < 0.08 ? 'Error: command failed with exit code 1' : 'ok',
            is_error: rand() < 0.08,
          })),
        },
        uuid: uuid(rand),
        timestamp: new Date(t).toISOString(),
      }
      lines.push(tr); parent = tr.uuid
    }

    if (i > 0 && i < turns - 1 && rand() < 0.35) {
      advance()
      const uf = { ...common(), type: 'user', message: { role: 'user', content: pick(rand, ['looks good, now add a test for the empty case', 'ship it', 'can you also handle the timeout path?', 'why did that change break the build?']) }, uuid: uuid(rand), timestamp: new Date(t).toISOString() }
      lines.push(uf); parent = uf.uuid
    }

    if (willCompact && i === Math.floor(turns / 2)) {
      advance()
      lines.push({
        ...common(),
        type: 'system',
        subtype: 'compact_boundary',
        compactMetadata: { trigger: rand() < 0.7 ? 'auto' : 'manual', preTokens: intBetween(rand, 120000, 175000) },
        uuid: uuid(rand),
        timestamp: new Date(t).toISOString(),
      })
    }
  }

  lines.push({ type: 'summary', summary: title, leafUuid: parent })
  return lines
}

function generate(outDir, opts) {
  const rand = mulberry32(opts.seed)
  const days = opts.days
  const now = Date.now()
  const dayMs = 86400_000

  assertSafeOutDir(outDir, process.env)
  rmrf(outDir)
  fs.mkdirSync(outDir, { recursive: true })

  const dailyActivity = []
  const tokensByDate = []
  const dailyModelTokens = []
  const modelUsage = {}
  const hourCounts = {}
  let totalSessions = 0
  let totalMessages = 0
  let longest = { sessionId: '', duration: 0, messageCount: 0, timestamp: '' }
  const historyEntries = []
  let slugIdx = 0

  const dayPlans = []
  for (let d = days - 1; d >= 0; d--) {
    const dayStart = now - d * dayMs
    const date = new Date(dayStart).toISOString().slice(0, 10)
    const dow = new Date(dayStart).getDay()
    const idle = rand() < (dow === 0 || dow === 6 ? 0.6 : 0.2)
    const sessions = []

    const sessionsToday = idle ? 0 : intBetween(rand, 1, 4)
    for (let s = 0; s < sessionsToday; s++) {
      const project = pick(rand, PROJECTS)
      const sessionId = uuid(rand)
      const slug = SLUGS[slugIdx++ % SLUGS.length]
      const version = pick(rand, VERSIONS)
      const branch = pick(rand, BRANCHES)
      const titleIdx = intBetween(rand, 0, TITLES.length - 1)
      const title = TITLES[titleIdx]
      const lines = buildSession(rand, { project, dayStart, sessionId, slug, version, branch, title })
      sessions.push({ project, sessionId, lines, files: [] })
    }
    dayPlans.push({ date, sessions })
  }

  const agentSummary = enrichSessions(sampleRng(mulberry32((opts.seed ^ 0x5bd1e995) >>> 0)), dayPlans.flatMap((p) => p.sessions), outDir)

  const addTokens = (dayTokensByModel, m, u) => {
    const mu = (modelUsage[m] = modelUsage[m] ?? { inputTokens: 0, outputTokens: 0, cacheReadInputTokens: 0, cacheCreationInputTokens: 0, costUSD: 0, webSearchRequests: 0 })
    mu.inputTokens += u.input_tokens
    mu.outputTokens += u.output_tokens
    mu.cacheReadInputTokens += u.cache_read_input_tokens
    mu.cacheCreationInputTokens += u.cache_creation_input_tokens
    const tot = u.input_tokens + u.output_tokens + u.cache_read_input_tokens + u.cache_creation_input_tokens
    dayTokensByModel[m] = (dayTokensByModel[m] ?? 0) + tot
  }

  for (const { date, sessions } of dayPlans) {
    let dayMessages = 0
    let daySessions = 0
    let dayTools = 0
    const dayTokensByModel = {}

    for (const { project, sessionId, lines, files } of sessions) {
      const projectDir = path.join(outDir, 'projects', project.slug)
      fs.mkdirSync(projectDir, { recursive: true })
      fs.writeFileSync(path.join(projectDir, `${sessionId}.jsonl`), lines.map((l) => JSON.stringify(l)).join('\n') + '\n')
      writeSessionFiles(fs, path.join(projectDir, sessionId), files)
      for (const f of files) {
        if (!f.lines) continue
        for (const l of f.lines) {
          if (l.type === 'assistant' && l.message?.usage && l.message.model) addTokens(dayTokensByModel, l.message.model, l.message.usage)
        }
      }

      let sessMsgs = 0
      let firstTs = null
      let lastTs = null
      for (const l of lines) {
        if (l.timestamp) { if (!firstTs) firstTs = l.timestamp; lastTs = l.timestamp }
        if (l.type === 'user' && typeof l.message?.content === 'string' && !l.origin) {
          historyEntries.push({ display: l.message.content, timestamp: Math.floor(new Date(l.timestamp).getTime()), project: project.path })
        }
        if (l.type === 'user' || l.type === 'assistant') { sessMsgs++; dayMessages++ }
        if (l.type === 'assistant') {
          const h = new Date(l.timestamp).getHours()
          hourCounts[h] = (hourCounts[h] ?? 0) + 1
          const u = l.message?.usage
          const m = l.message?.model
          if (u && m) addTokens(dayTokensByModel, m, u)
          for (const c of l.message?.content ?? []) {
            if (c.type === 'tool_use') {
              dayTools++
              if (c.name === 'WebSearch' && m) modelUsage[m].webSearchRequests++
            }
          }
        }
      }
      daySessions++
      totalSessions++
      const durMin = firstTs && lastTs ? (new Date(lastTs) - new Date(firstTs)) / 60000 : 0
      if (durMin > longest.duration) longest = { sessionId, duration: durMin, messageCount: sessMsgs, timestamp: firstTs }
    }

    totalMessages += dayMessages
    dailyActivity.push({ date, messageCount: dayMessages, sessionCount: daySessions, toolCallCount: dayTools })
    tokensByDate.push({ date, tokensByModel: dayTokensByModel })
    dailyModelTokens.push({ date, tokensByModel: dayTokensByModel })
  }

  for (const [model, mu] of Object.entries(modelUsage)) {
    const r = samplePricingFor(model)
    mu.costUSD = (mu.inputTokens * r.input + mu.outputTokens * r.output + mu.cacheCreationInputTokens * r.cacheWrite + mu.cacheReadInputTokens * r.cacheRead) / 1_000_000
  }

  const firstSessionDate = dailyActivity[0]?.date ?? new Date(now).toISOString().slice(0, 10)
  const statsCache = {
    version: 3,
    lastComputedDate: new Date(now).toISOString().slice(0, 10),
    dailyActivity,
    tokensByDate,
    dailyModelTokens,
    modelUsage,
    totalSessions,
    totalMessages,
    longestSession: longest,
    firstSessionDate,
    hourCounts,
    totalSpeculationTimeSavedMs: intBetween(rand, 200000, 900000),
  }
  writeJSON(path.join(outDir, 'stats-cache.json'), statsCache)

  historyEntries.sort((a, b) => a.timestamp - b.timestamp)
  fs.writeFileSync(path.join(outDir, 'history.jsonl'), historyEntries.map((e) => JSON.stringify(e)).join('\n') + '\n')

  writeJSON(path.join(outDir, 'settings.json'), {
    model: 'claude-opus-4-8',
    includeCoAuthoredBy: false,
    enableAllProjectMcpServers: false,
    permissions: { allow: ['Bash(npm test)', 'Bash(go build:*)', 'Read(*)'], deny: [] },
  })

  const plansDir = path.join(outDir, 'plans')
  fs.mkdirSync(plansDir, { recursive: true })
  fs.writeFileSync(path.join(plansDir, 'payments-refactor.md'), '# Payments webhook hardening\n\n- [x] Reproduce the 500 on empty carts\n- [x] Add guard + unit test\n- [ ] Backfill idempotency keys\n- [ ] Roll out behind a flag\n')
  fs.writeFileSync(path.join(plansDir, 'dashboard-perf.md'), '# Dashboard performance\n\n- [x] Profile the project list query\n- [x] Batch the N+1\n- [ ] Add a covering index\n')

  const taskSession = uuid(rand)
  const tasksDir = path.join(outDir, 'tasks', taskSession)
  fs.mkdirSync(tasksDir, { recursive: true })
  const sampleTasks = [
    { content: 'Add guard for empty cart', status: 'completed' },
    { content: 'Write regression test', status: 'completed' },
    { content: 'Wire up CI workflow', status: 'in_progress' },
    { content: 'Document the runbook', status: 'pending' },
  ]
  sampleTasks.forEach((t, i) => writeJSON(path.join(tasksDir, `task-${i + 1}.json`), { id: `task-${i + 1}`, ...t, activeForm: t.content }))

  const memDir = path.join(outDir, 'projects', PROJECTS[0].slug, 'memory')
  fs.mkdirSync(memDir, { recursive: true })
  fs.writeFileSync(path.join(memDir, 'MEMORY.md'), '# acme-web notes\n\n- Cart state lives in a Zustand store, not React context.\n- The checkout 500 was an empty-array assumption in the webhook handler.\n')

  writeJSON(path.join(outDir, '.claude.json'), ACCOUNT_STUB)
  fs.writeFileSync(path.join(outDir, DEMO_MARKER), DEMO_VERSION + '\n')

  return { totalSessions, totalMessages, days, projects: PROJECTS.length, ...agentSummary }
}

if (require.main === module) {
  const args = parseArgs(process.argv.slice(2))
  const outDir = args.out
    ? path.resolve(String(args.out))
    : path.join(__dirname, '..', 'sample-data', '.claude')
  const days = Number(args.days) >= 1 ? Math.floor(Number(args.days)) : 90
  const seed = Number(args.seed) >= 0 ? Math.floor(Number(args.seed)) : 42

  const res = generate(outDir, { days, seed })
  console.log(`Generated demo dataset → ${outDir}`)
  console.log(`  ${res.totalSessions} sessions, ${res.totalMessages} messages, ${res.projects} projects, ${res.days} days`)
  console.log(`  ${res.agents} agents in ${res.agentSessions} sessions, ${res.workflows.length} workflow runs`)
}

module.exports = { generate, assertSafeOutDir, isCurrentDemo, MODELS, FALLBACK_PRICED_MODEL, samplePricingFor }
