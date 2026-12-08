const path = require('path')

const MODEL_ALIASES = {
  sonnet: 'claude-sonnet-4-6-20251101',
  haiku: 'claude-haiku-4-5-20251001',
}

const FALLBACK_PRICED_MODEL = 'claude-opus-5-6'

const AGENT_SPECS = [
  { type: 'Explore', description: 'Map the checkout code paths', prompt: 'Find every place the cart total is computed. List file:line references and note which ones assume a non-empty items array.' },
  { type: 'general-purpose', description: 'Write regression tests', prompt: 'Add regression tests for the empty-cart checkout. Cover the webhook handler and the API route; run them and report the results.' },
  { type: 'code-reviewer', description: 'Review the webhook fix', prompt: 'Review the diff on this branch for correctness, missing error handling and test gaps. Report findings with file:line references.' },
  { type: 'Plan', description: 'Plan the soft-delete migration', prompt: 'Design a zero-downtime migration that adds a deleted_at column to users. List the steps, the backfill and the rollback.' },
  { type: 'general-purpose', description: 'Profile the dashboard query', prompt: 'Profile the project list endpoint, find where the time goes and propose the smallest fix.' },
  { type: 'Explore', description: 'Find flaky CI steps', prompt: 'Read the last CI logs and the workflow files. Which steps fail intermittently, and why?' },
  { type: 'general-purpose', description: 'Update the deployment runbook', prompt: 'Bring docs/runbook.md in line with the current deploy scripts. Keep it short.' },
  { type: 'code-reviewer', description: 'Check the rate limiter', prompt: 'Review the rate limiting middleware for bypasses and off-by-one window errors.' },
]

const CHILD_SPECS = [
  { type: 'Explore', description: 'Check call sites of the session helper', prompt: 'List every caller of getSession() and whether it handles a null session.' },
  { type: 'general-purpose', description: 'Run the slow test shard', prompt: 'Run the integration shard that times out on CI and capture the slowest tests.' },
]

const AGENT_TOOLS = ['Read', 'Grep', 'Glob', 'Bash', 'Edit']
const AGENT_TEXT = [
  'Reading the handler first to see how the items array flows through.',
  'Two call sites skip the guard. Checking whether either is reachable from the API.',
  'Running the focused tests before touching anything else.',
  'The fix is local to the handler; no other module needs to change.',
]
const RESULT_TEXT = [
  'Done. Two call sites assumed a non-empty array; both are fixed and covered by tests.',
  'Summary: the slow path is an N+1 in the project list. Batching it brings p95 from 1.8s to 140ms.',
  'No blocking issues. One nit: the retry loop logs the full payload, which includes the customer email.',
  'Plan written to the PR description: add the column nullable, backfill in batches of 5k, then add the constraint.',
]

const WORKFLOWS = {
  completed: {
    name: 'fix-and-verify',
    summary: 'Investigate the checkout 500, fix it, and verify the fix',
    inline: false,
    phases: [
      { title: 'Investigate', detail: 'Explorers map the failure from three angles', agents: [
        { label: 'trace the 500 from the logs', type: 'Explore' },
        { label: 'map cart total call sites', type: 'Explore' },
        { label: 'read the webhook contract', type: 'workflow-subagent' },
      ] },
      { title: 'Fix & verify', detail: 'One agent fixes, two verify', agents: [
        { label: 'apply the guard', type: 'workflow-subagent', attempt: 2, reason: 'stalled' },
        { label: 'run the regression suite', type: 'workflow-subagent' },
        { label: 'review the diff', type: 'code-reviewer' },
      ] },
    ],
  },
  failed: {
    name: 'dependency-upgrade',
    summary: 'Upgrade the payments SDK across services',
    inline: true,
    phases: [
      { title: 'Audit', detail: 'Find every service on the old SDK', agents: [
        { label: 'scan go.mod files', type: 'Explore' },
        { label: 'scan package.json files', type: 'Explore' },
      ] },
      { title: 'Upgrade', detail: 'Bump and fix compile errors per service', agents: [
        { label: 'upgrade payments-api', type: 'workflow-subagent' },
        { label: 'upgrade billing-worker', type: 'workflow-subagent', state: 'error', attempt: 3, reason: 'rate_limited', error: 'Agent exceeded its turn budget after 3 attempts' },
        { label: 'upgrade webhook-relay', type: 'workflow-subagent', state: 'error', error: 'go build ./... failed: undefined: stripe.CheckoutSessionParams' },
        { label: 'push the upgrade branch', type: 'workflow-subagent', blocked: true, error: 'blocked by safety classifier' },
      ] },
      { title: 'Verify', detail: 'Run every service test suite', agents: [
        { label: 'run payments-api tests', type: 'workflow-subagent', state: 'start' },
        { label: 'run billing-worker tests', type: 'workflow-subagent', state: 'start' },
      ] },
    ],
  },
  running: {
    name: 'dead-code-sweep',
    summary: 'Find and remove dead exports across the repo',
    inline: false,
    phases: [
      { title: 'Scan', detail: 'Find unused exports per package', agents: [
        { label: 'scan apps/web', type: 'Explore' },
        { label: 'scan packages/ui', type: 'Explore' },
        { label: 'scan packages/api', type: 'Explore' },
      ] },
      { title: 'Remove', detail: 'Delete what nothing imports', agents: [
        { label: 'remove dead exports in apps/web', type: 'workflow-subagent', state: 'progress' },
        { label: 'remove dead exports in packages/ui', type: 'workflow-subagent', state: 'queued' },
      ] },
    ],
  },
}

function usageFor(r, model, i = 0) {
  const base = model.startsWith('claude-opus') ? 1.0 : model.startsWith('claude-sonnet') ? 0.6 : 0.3
  const cacheWrite = i === 0 ? r.int(3000, 12000) : r.int(0, 2500)
  return {
    input_tokens: r.int(80, 900),
    output_tokens: Math.round(r.int(120, 800) * base),
    cache_read_input_tokens: r.int(6000, 40000) + i * 2500,
    cache_creation_input_tokens: cacheWrite,
    cache_creation: { ephemeral_5m_input_tokens: cacheWrite, ephemeral_1h_input_tokens: 0 },
    service_tier: 'standard',
  }
}

class Transcript {
  constructor(r, base, { parent = null, t }) {
    this.r = r
    this.base = base
    this.lines = []
    this.parent = parent
    this.t = t
    this.turns = 0
  }

  wait(lo, hi) { this.t += this.r.int(lo, hi) * 1000 }
  at(ms) { this.t = Math.max(this.t, ms) }
  iso() { return new Date(this.t).toISOString() }

  push(fields, parent = this.parent) {
    const line = { parentUuid: parent, ...this.base, ...fields, uuid: this.r.uuid(), timestamp: this.iso() }
    this.lines.push(line)
    if (fields.type === 'user' || fields.type === 'assistant') this.parent = line.uuid
    return line
  }

  user(content, extra = {}) {
    return this.push({ type: 'user', message: { role: 'user', content }, ...extra })
  }

  notification(taskId, toolUseId, status, summary) {
    const body = [
      '<task-notification>',
      `<task-id>${taskId}</task-id>`,
      toolUseId ? `<tool-use-id>${toolUseId}</tool-use-id>` : null,
      `<status>${status}</status>`,
      `<summary>${summary}</summary>`,
      '</task-notification>',
    ].filter(Boolean).join('\n')
    return this.user(body, { promptSource: 'system', origin: { kind: 'task-notification' } })
  }

  assistant(model, content) {
    const line = this.push({ type: 'assistant', message: { role: 'assistant', model, content, usage: usageFor(this.r, model, this.turns) } })
    this.turns++
    return line
  }

  results(assistantLine, results) {
    for (const res of results) {
      this.push({
        type: 'user',
        message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: res.id, content: res.content, ...(res.isError ? { is_error: true } : {}) }] },
        ...(res.toolUseResult ? { toolUseResult: res.toolUseResult } : {}),
      }, assistantLine.uuid)
    }
  }

  turnDuration(startMs) {
    this.push({ type: 'system', subtype: 'turn_duration', durationMs: Math.max(1000, this.t - startMs) })
  }

  end() { return this.t }
}

function toolInput(r, name, cwd) {
  if (name === 'Bash') return { command: r.pick(['npm test -- cart', 'go test ./...', 'git diff --stat', 'npm run lint']) }
  if (name === 'Grep' || name === 'Glob') return { pattern: r.pick(['items.length', 'getSession', 'TODO', '**/*.test.ts']) }
  return { file_path: `${cwd}/src/${r.pick(['handler', 'cart', 'routes', 'db'])}.ts` }
}

function agentSteps(r, tr, model, cwd, steps) {
  let toolCalls = 0
  for (let k = 0; k < steps; k++) {
    tr.wait(4, 40)
    const name = r.pick(AGENT_TOOLS)
    const id = r.toolu()
    const a = tr.assistant(model, [{ type: 'text', text: r.pick(AGENT_TEXT) }, { type: 'tool_use', id, name, input: toolInput(r, name, cwd) }])
    toolCalls++
    tr.wait(1, 6)
    tr.results(a, [{ id, content: name === 'Bash' ? 'Tests: 14 passed, 14 total' : 'ok' }])
  }
  return toolCalls
}

function launchedText(agentId) {
  return `Async agent launched successfully.\nagentId: ${agentId} (use SendMessage with to: '${agentId}' to continue this agent)\nThe agent is working in the background. You will be notified automatically when it completes.`
}

function agentBase(s, agentId) {
  return { isSidechain: true, userType: 'external', cwd: s.cwd, sessionId: s.sessionId, version: s.version, gitBranch: s.branch, agentId, slug: s.slug }
}

function jsonl(lines) {
  return lines.map((l) => JSON.stringify(l)).join('\n') + '\n'
}

function agentRun(r, s, { spec, id, toolUseId, model, start, depth, outcome, child }) {
  const tr = new Transcript(r, agentBase(s, id), { t: start })
  tr.user(spec.prompt)
  const files = []
  agentSteps(r, tr, model, s.cwd, r.int(1, 2))

  if (child) {
    const childId = r.agentId()
    const childToolUse = r.toolu()
    tr.wait(3, 10)
    const a = tr.assistant(model, [
      { type: 'text', text: 'Handing the call-site audit to a helper while I keep going.' },
      { type: 'tool_use', id: childToolUse, name: 'Agent', input: { description: child.spec.description, subagent_type: child.spec.type, prompt: child.spec.prompt, run_in_background: true } },
    ])
    tr.wait(1, 2)
    tr.results(a, [{ id: childToolUse, content: [{ type: 'text', text: launchedText(childId) }], toolUseResult: { isAsync: true, status: 'async_launched', agentId: childId, description: child.spec.description } }])
    const sub = agentRun(r, s, { spec: child.spec, id: childId, toolUseId: childToolUse, model: MODEL_ALIASES.haiku, start: tr.t + 1500, depth: depth + 1, outcome: child.outcome })
    files.push(...sub.files)
    tr.at(sub.end + 2000)
    tr.notification(childId, childToolUse, child.outcome, `Agent "${child.spec.description}" ${child.outcome}`)
  }

  if (outcome === 'stopped') {
    agentSteps(r, tr, model, s.cwd, 1)
  } else {
    agentSteps(r, tr, model, s.cwd, r.int(1, 3))
    tr.wait(5, 30)
    tr.assistant(model, [{ type: 'text', text: outcome === 'failed' ? 'I could not finish: the test database is not reachable from this sandbox (ECONNREFUSED 127.0.0.1:5432).' : r.pick(RESULT_TEXT) }])
  }

  const meta = { agentType: spec.type, description: spec.description, toolUseId, spawnDepth: depth }
  files.push({ rel: `subagents/agent-${id}.meta.json`, json: meta })
  files.push({ rel: `subagents/agent-${id}.jsonl`, lines: tr.lines })
  return { files, end: tr.end(), tr }
}

function agentGroupEpisode(r, s, parent, start, opts) {
  const main = new Transcript(r, s.mainBase, { parent, t: start })
  const count = opts.outcomes.length
  const specs = r.shuffle(AGENT_SPECS).slice(0, count)
  const launches = specs.map((spec, i) => {
    const alias = r.chance(0.4) ? r.pick(['sonnet', 'haiku']) : undefined
    return { spec, id: r.agentId(), toolUseId: r.toolu(), alias, model: alias ? MODEL_ALIASES[alias] : s.model, outcome: opts.outcomes[i] }
  })

  const a1 = main.assistant(s.model, [
    { type: 'text', text: `I'll split this across ${count} background agent${count > 1 ? 's' : ''} and pull the results together.` },
    ...launches.map((l) => ({
      type: 'tool_use', id: l.toolUseId, name: 'Agent',
      input: { description: l.spec.description, subagent_type: l.spec.type, prompt: l.spec.prompt, run_in_background: true, ...(l.alias ? { model: l.alias } : {}) },
    })),
  ])
  main.wait(1, 3)
  main.results(a1, launches.map((l) => ({
    id: l.toolUseId,
    content: [{ type: 'text', text: launchedText(l.id) }],
    toolUseResult: { isAsync: true, status: 'async_launched', agentId: l.id, description: l.spec.description, prompt: l.spec.prompt },
  })))
  main.turnDuration(start)

  const files = []
  const events = []
  const runs = launches.map((l, i) => {
    const child = opts.nested && i === 0 ? { spec: r.pick(CHILD_SPECS), outcome: opts.childOutcome } : undefined
    const run = agentRun(r, s, { spec: l.spec, id: l.id, toolUseId: l.toolUseId, model: l.model, start: main.t + 1000 + i * 1500, depth: 1, outcome: l.outcome, child })
    files.push(...run.files)
    if (l.outcome === 'stopped') events.push({ at: run.end + r.int(5, 20) * 1000, kind: 'stop', l })
    else events.push({ at: run.end + 2000, kind: 'notify', l })
    return { l, run }
  })

  events.sort((a, b) => a.at - b.at)
  for (const e of events) {
    main.at(e.at)
    const turnStart = main.t
    if (e.kind === 'stop') {
      const stopId = r.toolu()
      const a = main.assistant(s.model, [
        { type: 'text', text: `"${e.l.spec.description}" is going in circles; stopping it.` },
        { type: 'tool_use', id: stopId, name: 'TaskStop', input: { task_id: e.l.id } },
      ])
      main.wait(1, 2)
      main.results(a, [{ id: stopId, content: `Successfully stopped task: ${e.l.id}` }])
    } else {
      main.notification(e.l.id, e.l.toolUseId, e.l.outcome, `Agent "${e.l.spec.description}" ${e.l.outcome}`)
      main.wait(3, 12)
      main.assistant(s.model, [{ type: 'text', text: e.l.outcome === 'failed' ? `"${e.l.spec.description}" failed; I'll take that part myself.` : `"${e.l.spec.description}" is done.` }])
    }
    main.turnDuration(turnStart)
  }

  const continued = opts.continued ? runs.find((x) => x.l.outcome === 'completed') : undefined
  if (continued) {
    main.wait(20, 90)
    main.user('nice, ask that agent to also cover the timeout path')
    main.wait(3, 8)
    const turnStart = main.t
    const sendId = r.toolu()
    const message = 'Also cover the timeout path: the upstream call can hang for 30s. Add a test for it.'
    const a = main.assistant(s.model, [{ type: 'tool_use', id: sendId, name: 'SendMessage', input: { to: continued.l.id, message } }])
    main.wait(1, 2)
    main.results(a, [{ id: sendId, content: `Message sent to ${continued.l.id}. It will resume in the background.` }])
    main.turnDuration(turnStart)

    const tr = continued.run.tr
    tr.at(main.t + 1000)
    tr.user(message)
    agentSteps(r, tr, continued.l.model, s.cwd, 2)
    tr.wait(5, 20)
    tr.assistant(continued.l.model, [{ type: 'text', text: 'Timeout path covered: the client now aborts after 10s and the new test asserts the 504.' }])

    main.at(tr.end() + 2000)
    main.notification(continued.l.id, continued.l.toolUseId, 'completed', `Agent "${continued.l.spec.description}" completed`)
    main.wait(3, 10)
    main.assistant(s.model, [{ type: 'text', text: 'Timeout path is covered too.' }])
  }

  return { lines: main.lines, end: main.end(), lastUuid: main.parent, files, agents: files.filter((f) => f.json).length }
}

function workflowScript(def) {
  const phases = def.phases.map((p) => `  await phase(${JSON.stringify(p.title)}, () => Promise.all([\n${p.agents.map((a) => `    agent(${JSON.stringify(a.label)}),`).join('\n')}\n  ]))`).join('\n')
  return `export const meta = { name: '${def.name}', description: ${JSON.stringify(def.summary)} }\n\nexport default async function run({ phase, agent }) {\n${phases}\n}\n`
}

function workflowEpisode(r, s, parent, start, kind) {
  const def = WORKFLOWS[kind]
  const runId = `wf_${r.hex(8)}-${r.hex(4)}`
  const taskId = `w${r.hex(8)}`
  const script = workflowScript(def)
  const runRel = `subagents/workflows/${runId}`
  const scriptPath = def.inline
    ? path.join(s.sessionDir, 'workflows', 'scripts', `${def.name}-${runId}.js`)
    : `${s.cwd}/.claude/workflows/${def.name}.mjs`
  const args = { target: s.cwd.split('/').pop() }

  const main = new Transcript(r, s.mainBase, { parent, t: start })
  main.user(`run the ${def.name} workflow on this repo`)
  main.wait(3, 8)
  const turnStart = main.t
  const launchId = r.toolu()
  const a = main.assistant(s.model, [
    { type: 'text', text: `Starting the ${def.name} workflow in the background.` },
    { type: 'tool_use', id: launchId, name: 'Workflow', input: def.inline ? { script, args } : { scriptPath, args } },
  ])
  main.wait(1, 3)
  main.results(a, [{
    id: launchId,
    content: `Workflow launched in background. Task ID: ${taskId}\nRun ID: ${runId}`,
    toolUseResult: { status: 'async_launched', taskId, taskType: 'local_workflow', workflowName: def.name, runId, summary: def.summary, transcriptDir: path.join(s.sessionDir, runRel), scriptPath },
  }])
  main.turnDuration(turnStart)

  const runStart = main.t + 2000
  const files = []
  const progress = []
  const journal = [{ type: 'launched' }]
  let cursor = runStart
  let index = 0
  let totalTokens = 0
  let totalToolCalls = 0

  def.phases.forEach((phase, p) => {
    const phaseIndex = p + 1
    progress.push({ type: 'workflow_phase', index: phaseIndex, title: phase.title })
    const phaseStart = cursor
    let phaseEnd = phaseStart
    phase.agents.forEach((spec, j) => {
      index++
      const state = spec.state ?? (spec.blocked ? 'error' : 'done')
      const entry = { type: 'workflow_agent', index, label: spec.label, phaseIndex, phaseTitle: phase.title, agentType: spec.type, model: `${s.model}[1m]`, state, queuedAt: phaseStart, attempt: spec.attempt ?? 1 }
      if (spec.reason) entry.lastAttemptReason = spec.reason
      if (spec.error) entry.error = spec.error
      if (spec.blocked) entry.blocked = true

      const startable = !spec.blocked && state !== 'start'
      if (!startable) {
        entry.lastProgressAt = phaseStart + 1000 * (j + 1)
        progress.push(entry)
        return
      }

      const agentId = r.agentId()
      const key = `v2:${r.hex(10)}`
      const startedAt = phaseStart + (j + 1) * 1500
      const tr = new Transcript(r, agentBase(s, agentId), { t: startedAt })
      tr.user(`${spec.label}. Report what you changed and anything you could not finish.`)
      if (state !== 'queued') {
        const steps = state === 'progress' ? 2 : r.int(2, 4)
        let toolCalls = 0
        for (let attempt = 1; attempt <= (spec.attempt ?? 1); attempt++) {
          if (attempt > 1) journal.push({ type: 'failed', key, agentId })
          journal.push({ type: 'started', key, agentId, label: spec.label, phase: phase.title })
          toolCalls += agentSteps(r, tr, s.model, s.cwd, steps)
        }
        if (state === 'done') {
          tr.wait(4, 20)
          const preview = r.pick(RESULT_TEXT)
          tr.assistant(s.model, [{ type: 'text', text: preview }])
          entry.resultPreview = preview
          journal.push({ type: 'result', key, agentId, result: { summary: preview } })
        } else if (state === 'error') {
          tr.wait(4, 20)
          tr.assistant(s.model, [{ type: 'text', text: `Stopping: ${spec.error}` }])
          journal.push({ type: 'failed', key, agentId })
        }
        const tokens = tr.lines.reduce((sum, l) => sum + (l.message?.usage ? l.message.usage.input_tokens + l.message.usage.output_tokens : 0), 0)
        Object.assign(entry, { agentId, startedAt, toolCalls, tokens, durationMs: tr.end() - startedAt, lastToolName: 'Bash', lastProgressAt: tr.end() })
        totalTokens += tokens
        totalToolCalls += toolCalls
      }
      files.push({ rel: `${runRel}/agent-${agentId}.meta.json`, json: { agentType: spec.type, description: spec.label, workflowPhase: phase.title, spawnDepth: 1 } })
      files.push({ rel: `${runRel}/agent-${agentId}.jsonl`, lines: tr.lines })
      phaseEnd = Math.max(phaseEnd, tr.end())
      progress.push(entry)
    })
    cursor = phaseEnd + 3000
  })

  files.push({ rel: `${runRel}/journal.jsonl`, lines: journal })
  if (def.inline) files.push({ rel: `workflows/scripts/${def.name}-${runId}.js`, text: script })

  const runEnd = cursor
  if (kind === 'running') {
    return { lines: main.lines, end: main.end(), lastUuid: main.parent, files, runId, agents: files.filter((f) => f.json).length }
  }

  const status = kind === 'completed' ? 'completed' : 'failed'
  const failedAgents = progress.filter((e) => e.type === 'workflow_agent' && e.state === 'error').length
  files.push({
    rel: `workflows/${runId}.json`,
    json: {
      runId,
      timestamp: new Date(runEnd).toISOString(),
      taskId,
      script,
      scriptPath,
      args,
      result: status === 'completed' ? { fixed: true, testsAdded: 4 } : null,
      agentCount: index,
      logs: def.phases.map((p) => `phase ${p.title}: ${p.agents.length} agents`),
      durationMs: runEnd - runStart,
      ...(status === 'failed' ? { error: `Phase "Upgrade" failed: ${failedAgents} agents errored` } : {}),
      summary: def.summary,
      workflowName: def.name,
      status,
      startTime: runStart,
      phases: def.phases.map((p) => ({ title: p.title, detail: p.detail })),
      defaultModel: `${s.model}[1m]`,
      workflowProgress: progress,
      totalTokens,
      totalToolCalls,
    },
  })

  main.at(runEnd + 2000)
  main.notification(taskId, launchId, status, `Workflow "${def.name}" ${status}`)
  main.wait(4, 12)
  main.assistant(s.model, [{ type: 'text', text: status === 'completed' ? 'The workflow finished: the guard is in, tests pass and the review found nothing blocking.' : 'The upgrade workflow failed in the Upgrade phase; billing-worker and webhook-relay need a manual look.' }])
  return { lines: main.lines, end: main.end(), lastUuid: main.parent, files, runId, agents: files.filter((f) => f.json && !f.rel.startsWith('workflows/')).length }
}

function testOutput(r) {
  const suites = ['cart', 'checkout', 'webhook', 'auth', 'routes', 'db', 'rate-limit', 'session']
  const out = ['> acme-web@2.4.0 test', '> vitest run --reporter=verbose', '']
  for (let i = 0; i < 640; i++) {
    const suite = suites[i % suites.length]
    const failed = i % 97 === 13
    out.push(` ${failed ? '×' : '✓'} src/${suite}/${suite}.test.ts > ${suite} > case ${i + 1}: ${r.pick(['handles empty input', 'rejects a stale token', 'retries once on 503', 'keeps the total in cents', 'paginates past 100 rows'])} ${r.int(1, 240)}ms`)
  }
  out.push('', ' Test Files  2 failed | 46 passed (48)', '      Tests  7 failed | 633 passed (640)', '   Duration  41.82s')
  return out.join('\n')
}

function failureTable() {
  const rows = ['| # | Test | Cause | Fix |', '|---|------|-------|-----|']
  const causes = ['asserts on a float total', 'shares a DB row with another test', 'depends on wall-clock time', 'expects the old error message']
  for (let i = 0; i < 36; i++) rows.push(`| ${i + 1} | case ${i * 97 + 14} | ${causes[i % causes.length]} | ${i % 2 ? 'use integer cents' : 'isolate the fixture'} |`)
  return rows.join('\n')
}

function tallTurnEpisode(r, s, parent, start) {
  const main = new Transcript(r, s.mainBase, { parent, t: start })
  main.user('run the whole test suite verbose and tell me what is flaky')
  main.wait(3, 8)
  const turnStart = main.t
  const bashId = r.toolu()
  const thinking = [
    'The user wants the full verbose run, not just the failing shard. That output will be long, so I should read it once and summarise by cause rather than by test.',
    'Seven failures across two files. Three of them assert on floating point totals, which matches the cents-vs-dollars bug from last week. The other four share a database row with the checkout tests, so they only fail when the shards run in this order.',
    'I should not retry the run to "confirm" flakiness; the ordering explains it. Propose integer cents and per-test fixtures.',
  ].join('\n\n')
  const a = main.assistant(FALLBACK_PRICED_MODEL, [
    { type: 'thinking', thinking, signature: 'demo' },
    { type: 'text', text: 'Running the full suite with the verbose reporter.' },
    { type: 'tool_use', id: bashId, name: 'Bash', input: { command: 'npm test -- --reporter=verbose', description: 'Run the full test suite verbosely' } },
  ])
  main.wait(40, 60)
  main.results(a, [{ id: bashId, content: testOutput(r), isError: true }])
  main.wait(5, 15)
  main.assistant(FALLBACK_PRICED_MODEL, [
    { type: 'thinking', thinking: 'Group by cause, then give one fix per cause.', signature: 'demo' },
    { type: 'text', text: `Seven failures, two causes. Here is every test I would touch:\n\n${failureTable()}\n\nNone of them is flaky in the random sense: they fail when the shards run in this order. Want me to apply both fixes?` },
  ])
  main.turnDuration(turnStart)
  return { lines: main.lines, end: main.end(), lastUuid: main.parent, files: [], agents: 0 }
}

function inject(lines, at, build, files = []) {
  let parent = null
  for (let k = at - 1; k >= 0; k--) {
    if (lines[k].type === 'user' || lines[k].type === 'assistant') { parent = lines[k].uuid; break }
  }
  const before = [...lines.slice(0, at)].reverse().find((l) => l.timestamp)
  const start = Date.parse(before.timestamp) + 5000
  const ep = build(parent, start)
  const next = lines.slice(at).find((l) => l.timestamp)
  const shift = next ? Math.max(0, ep.end + 5000 - Date.parse(next.timestamp)) : 0
  const from = next ? Date.parse(next.timestamp) : Infinity
  const laterAgentLines = files.flatMap((f) => f.lines ?? []).filter((l) => l.timestamp && Date.parse(l.timestamp) >= from)
  for (const l of [...lines.slice(at), ...laterAgentLines]) {
    if (l.timestamp && shift) l.timestamp = new Date(Date.parse(l.timestamp) + shift).toISOString()
  }
  const firstMsg = lines.slice(at).find((l) => l.type === 'user' || l.type === 'assistant')
  if (firstMsg) firstMsg.parentUuid = ep.lastUuid
  const summary = lines.find((l) => l.type === 'summary')
  if (summary && !firstMsg) summary.leafUuid = ep.lastUuid
  lines.splice(at, 0, ...ep.lines)
  return ep
}

function midAssistantIndex(lines) {
  const idx = lines.flatMap((l, i) => (l.type === 'assistant' ? [i] : []))
  return idx[Math.max(1, Math.floor(idx.length / 2))] ?? lines.length - 1
}

function sessionContext(session, outDir) {
  const first = session.lines[0]
  const model = session.lines.find((l) => l.type === 'assistant')?.message?.model
  return {
    sessionId: session.sessionId,
    cwd: first.cwd,
    version: first.version,
    branch: first.gitBranch,
    slug: first.slug,
    model,
    sessionDir: path.join(outDir, 'projects', session.project.slug, session.sessionId),
    mainBase: { isSidechain: false, userType: 'external', cwd: first.cwd, sessionId: session.sessionId, version: first.version, gitBranch: first.gitBranch, slug: first.slug },
  }
}

function enrichSessions(r, sessions, outDir) {
  const n = sessions.length
  const summary = { agentSessions: 0, agents: 0, workflows: [], thinking: null, tallTurn: null, fallbackPriced: null }
  if (n === 0) return summary
  const pickIndex = (f) => Math.min(n - 1, Math.floor(n * f))
  const showcase = new Map([
    [pickIndex(0.35), 'completed'],
    [pickIndex(0.5), 'tall'],
    [pickIndex(0.7), 'failed'],
    [n - 1, 'running'],
  ])

  sessions.forEach((session, i) => {
    const plan = showcase.get(i)
    const wantsAgents = plan === 'failed' || plan === 'tall' || (!plan && r.chance(0.28))
    if (!plan && !wantsAgents) return
    const s = sessionContext(session, outDir)
    const files = []

    if (wantsAgents) {
      const forced = plan === 'failed'
      const count = forced ? 4 : r.int(1, 3)
      const outcomes = forced
        ? ['completed', 'failed', 'stopped', 'completed']
        : Array.from({ length: count }, () => (r.chance(0.12) ? 'failed' : r.chance(0.1) ? 'stopped' : 'completed'))
      const ep = inject(session.lines, midAssistantIndex(session.lines), (parent, start) => agentGroupEpisode(r, s, parent, start, {
        outcomes,
        nested: forced || r.chance(0.3),
        childOutcome: forced ? 'failed' : r.chance(0.8) ? 'completed' : 'failed',
        continued: forced || r.chance(0.2),
      }))
      files.push(...ep.files)
      summary.agents += ep.agents
    }

    if (plan === 'tall') {
      inject(session.lines, session.lines.length - 1, (parent, start) => tallTurnEpisode(r, s, parent, start), files)
      summary.thinking = summary.tallTurn = summary.fallbackPriced = session.sessionId
    }

    if (plan === 'completed' || plan === 'failed' || plan === 'running') {
      const at = plan === 'running' ? session.lines.length - 1 : midAssistantIndex(session.lines)
      const ep = inject(session.lines, at, (parent, start) => workflowEpisode(r, s, parent, start, plan), files)
      files.push(...ep.files)
      summary.agents += ep.agents
      summary.workflows.push({ sessionId: session.sessionId, runId: ep.runId, status: plan })
    }

    if (files.some((f) => f.rel.endsWith('.jsonl') && !f.rel.endsWith('journal.jsonl'))) summary.agentSessions++
    session.files = files
  })
  return summary
}

function writeSessionFiles(fs, dir, files) {
  for (const f of files) {
    const file = path.join(dir, f.rel)
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, f.lines ? jsonl(f.lines) : f.json ? JSON.stringify(f.json, null, 2) + '\n' : f.text)
  }
}

module.exports = { enrichSessions, writeSessionFiles, FALLBACK_PRICED_MODEL }
