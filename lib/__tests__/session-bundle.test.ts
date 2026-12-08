import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
import fs from 'fs/promises'
import os from 'os'
import path from 'path'
import { gzipSync } from 'zlib'
import { isBundleFile, parseBundle, readBundle, unpackBundle } from '../../bin/session-bundle.js'
import { isBundlePath } from '../../bin/bundle-paths.js'

const ID = 'a0000000-0000-4000-8000-00000000000a'
const RUN = 'wf_abc123'
const SECRET_KEY = 'sk-ant-api03-AbCdEfGhIjKlMnOpQrStUvWxYz0123456789'

const at = (min: number) => new Date(Date.UTC(2026, 8, 25, 8, min)).toISOString()
const jsonl = (lines: unknown[]) => lines.map(l => JSON.stringify(l)).join('\n')
const call = (min: number, id: string, text: string) => ({
  type: 'assistant', timestamp: at(min), cwd: '/Users/jdoe/Dev/shop',
  message: { id, model: 'claude-opus-5-5', usage: { input_tokens: 1000, output_tokens: 200, cache_read_input_tokens: 5000 }, content: [{ type: 'text', text }] },
})

// A session as Claude Code leaves it on disk, with something to redact in every file
const FILES: Record<string, string> = {
  [`${ID}.jsonl`]: jsonl([
    { type: 'user', timestamp: at(1), cwd: '/Users/jdoe/Dev/shop', message: { content: `deploy with ANTHROPIC_API_KEY=${SECRET_KEY}` } },
    call(2, 'm1', 'Reading /Users/jdoe/Dev/shop/.env, owner jdoe@corp.test'),
    { type: 'ai-title', aiTitle: 'Deploy the shop' },
    { type: 'user', timestamp: at(3), message: { content: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'iVBORw0KGgo=' } }] } },
    call(4, 'm2', 'done'),
  ]) + '\n{not json, from /Users/jdoe\n',
  [`${ID}/subagents/agent-abc123.jsonl`]: jsonl([call(2, 's1', 'sub-agent in /Users/jdoe/Dev/shop')]),
  [`${ID}/subagents/agent-abc123.meta.json`]: JSON.stringify({ agentType: 'Explore', description: 'look in /Users/jdoe' }),
  [`${ID}/subagents/workflows/${RUN}/agent-def456.jsonl`]: jsonl([call(3, 'w1', 'workflow agent')]),
  [`${ID}/subagents/workflows/${RUN}/journal.jsonl`]: jsonl([{ agentId: 'def456', cwd: '/Users/jdoe/Dev/shop' }]),
  [`${ID}/workflows/${RUN}.json`]: JSON.stringify({ id: RUN, cwd: '/Users/jdoe/Dev/shop', scriptPath: 'SCRIPT_PATH' }),
  [`${ID}/workflows/scripts/review-${RUN}.js`]: `// by jdoe@corp.test\nexport const meta = {}`,
  // Not part of a session's layout: must stay out of the bundle
  [`${ID}/notes/private.txt`]: 'not for sharing',
  [`${ID}/subagents/agent-abc123.jsonl.bak`]: 'not for sharing',
}

describe('session bundle', () => {
  let tmpDir: string
  let previous: string | undefined
  let lib: typeof import('@/lib/session-bundle')
  let reader: typeof import('@/lib/claude-reader')

  async function useConfigDir(dir: string) {
    process.env.CLAUDE_CONFIG_DIR = dir
    vi.resetModules()
    lib = await import('@/lib/session-bundle')
    reader = await import('@/lib/claude-reader')
  }

  beforeAll(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'cc-tap-bundle-test-'))
    const projectDir = path.join(tmpDir, 'source', 'projects', '-Users-jdoe-Dev-shop')
    // A record names its script by absolute path, as Claude Code writes it
    const scriptPath = path.join(projectDir, ID, 'workflows', 'scripts', `review-${RUN}.js`)
    for (const [rel, text] of Object.entries(FILES)) {
      const target = path.join(projectDir, rel)
      await fs.mkdir(path.dirname(target), { recursive: true })
      await fs.writeFile(target, text.replace('SCRIPT_PATH', scriptPath))
    }
    previous = process.env.CLAUDE_CONFIG_DIR
    await useConfigDir(path.join(tmpDir, 'source'))
  })

  afterAll(async () => {
    if (previous === undefined) delete process.env.CLAUDE_CONFIG_DIR
    else process.env.CLAUDE_CONFIG_DIR = previous
    vi.resetModules()
    await fs.rm(tmpDir, { recursive: true, force: true })
  })

  const build = () => lib.buildSessionBundle(ID, { homeDir: '/Users/jdoe', username: 'jdoe' })

  it('packs the session files, and only those', async () => {
    const bundle = (await build())!
    expect(bundle.format).toBe('cc-tap-session-bundle')
    expect(bundle.session).toEqual({ id: ID, project: 'shop', title: 'Deploy the shop' })
    expect(bundle.files.map(f => f.path)).toEqual([
      'transcript.jsonl',
      'subagents/agent-abc123.jsonl',
      'subagents/agent-abc123.meta.json',
      `subagents/workflows/${RUN}/agent-def456.jsonl`,
      `subagents/workflows/${RUN}/journal.jsonl`,
      `workflows/scripts/review-${RUN}.js`,
      `workflows/${RUN}.json`,
    ])
    expect(lib.bundleFilename(bundle)).toBe('shop-a0000000.cctap')
  })

  it('leaves no secret, e-mail, home path or image in any file', async () => {
    const bundle = (await build())!
    const all = JSON.stringify(bundle)
    expect(all).not.toContain(SECRET_KEY)
    expect(all).not.toContain('jdoe')
    expect(all).not.toContain('corp.test')
    expect(all).not.toContain('iVBORw0KGgo=')
    expect(all).toContain('/Users/user/Dev/shop')
    expect(bundle.redaction.secrets).toBe(1)
    expect(bundle.redaction.emails).toBe(3)
    expect(bundle.redaction.attachments).toBe(1)
    expect(bundle.redaction.home_paths).toBeGreaterThanOrEqual(8)
  })

  it('carries a workflow script in its record, since the path to it does not travel', async () => {
    const bundle = (await build())!
    const record = JSON.parse(bundle.files.find(f => f.path === `workflows/${RUN}.json`)!.text)
    expect(record.script).toBe('// by [redacted email]\nexport const meta = {}')
  })

  it('answers null for a session it does not have, or an id that is not one', async () => {
    expect(await lib.buildSessionBundle('b0000000-0000-4000-8000-00000000000b')).toBeNull()
    expect(await lib.buildSessionBundle('../../etc/passwd')).toBeNull()
  })

  it('opens on another machine as the same session', async () => {
    const before = (await reader.getAllParsedSessions()).find(s => s.session_id === ID)!
    const file = path.join(tmpDir, 'shop.cctap')
    await fs.writeFile(file, lib.encodeBundle((await build())!))

    expect(isBundleFile(file)).toBe(true)
    expect(isBundleFile('/sessions/abc')).toBe(false)
    const opened = path.join(tmpDir, 'opened')
    expect(unpackBundle(readBundle(file), opened)).toBe(`/sessions/${ID}`)

    await useConfigDir(opened)
    const sessions = await reader.getAllParsedSessions()
    expect(sessions).toHaveLength(1)
    const after = sessions[0]
    expect(after.session_id).toBe(ID)
    expect(after.project_path).toBe('/Users/user/Dev/shop')
    expect(after.ai_title).toBe('Deploy the shop')
    for (const key of ['input_tokens', 'output_tokens', 'cache_read_input_tokens', 'assistant_message_count', 'user_message_count', 'start_time', 'last_activity'] as const) {
      expect(after[key], key).toEqual(before[key])
    }
    expect(after.model_usage).toEqual(before.model_usage)
    const { listSubagentFiles } = await import('@/lib/subagent-files')
    const jsonlPath = (await reader.findSessionJSONL(ID))!
    expect((await listSubagentFiles(jsonlPath, ID)).map(f => f.id).sort()).toEqual(['abc123', 'def456'])
  })

  it('reads a bundle the browser has already gunzipped', async () => {
    const file = path.join(tmpDir, 'plain.cctap')
    await fs.writeFile(file, JSON.stringify(await build()))
    expect(readBundle(file).sessionId).toBe(ID)
  })
})

describe('opening a bundle from someone else', () => {
  const valid = (over: Record<string, unknown> = {}) => ({
    format: 'cc-tap-session-bundle', version: 1, exported_at: '2026-09-25T08:00:00.000Z',
    session: { id: ID, project: 'shop' },
    files: [{ path: 'transcript.jsonl', text: '{}\n' }],
    ...over,
  })

  it('refuses what is not a bundle, with a reason', async () => {
    expect(() => parseBundle(null)).toThrow(/not a cc-tap session bundle/)
    expect(() => parseBundle({ kind: 'cclens-team-export', sessions: [] })).toThrow(/not a cc-tap session bundle/)
    expect(() => parseBundle(valid({ version: 2 }))).toThrow(/newer cc-tap/)
    expect(() => parseBundle(valid({ session: { id: '../../x' } }))).toThrow(/no valid session/)
    expect(() => parseBundle(valid({ files: [{ path: 'subagents/agent-ab.jsonl', text: '' }] }))).toThrow(/no session transcript/)

    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'cc-tap-bundle-bad-'))
    try {
      await fs.writeFile(path.join(dir, 'a.cctap'), 'hello')
      await fs.writeFile(path.join(dir, 'b.cctap'), gzipSync('hello'))
      expect(() => readBundle(path.join(dir, 'a.cctap'))).toThrow(/not a cc-tap session bundle/)
      expect(() => readBundle(path.join(dir, 'b.cctap'))).toThrow(/not a cc-tap session bundle/)
    } finally {
      await fs.rm(dir, { recursive: true, force: true })
    }
  })

  it('writes nothing outside the session, whatever the bundle says', async () => {
    const hostile = [
      '../escape.jsonl', '../../../../tmp/x', '/etc/passwd', 'subagents/../../x.jsonl', 'workflows/scripts/../../../x.js',
      'workflows/scripts/..js', 'subagents\\agent-ab.jsonl', 'settings.json', 'transcript.jsonl/x', 'subagents/agent-ab.sh',
      'workflows/scripts/a/b.js', 'subagents/workflows/wf_abc123/../../../x.jsonl',
    ]
    for (const p of hostile) expect(isBundlePath(p), p).toBe(false)

    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'cc-tap-bundle-hostile-'))
    try {
      const bundle = parseBundle(valid({
        session: { id: ID, project: '../../up' },
        files: [{ path: 'transcript.jsonl', text: '{}\n' }, ...hostile.map(p => ({ path: p, text: 'x' })), { path: 'subagents/agent-ab.jsonl', text: '{}\n' }],
      }))
      expect(bundle.files.map(f => f.path)).toEqual(['transcript.jsonl', 'subagents/agent-ab.jsonl'])

      const config = path.join(dir, 'config')
      unpackBundle(bundle, config)
      const written = (await fs.readdir(dir, { recursive: true, withFileTypes: true }))
        .filter(e => e.isFile())
        .map(e => path.relative(config, path.join(e.parentPath, e.name)).split(path.sep).join('/'))
        .sort()
      expect(written).toEqual([
        `projects/-shared-up/${ID}.jsonl`,
        `projects/-shared-up/${ID}/subagents/agent-ab.jsonl`,
      ])
    } finally {
      await fs.rm(dir, { recursive: true, force: true })
    }
  })
})
