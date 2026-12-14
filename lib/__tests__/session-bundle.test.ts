import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
import fs from 'fs/promises'
import os from 'os'
import path from 'path'
import { gzipSync } from 'zlib'
import { isBundleOnDisk, parseBundle, readBundle, unpackBundle } from '../../bin/session-bundle.js'
import { isBundlePath } from '../../bin/bundle-paths.js'
import { listZipEntries, readZipEntry, zipSync } from '../../bin/zip.js'

const ID = 'a0000000-0000-4000-8000-00000000000a'
const RUN = 'wf_abc123'
const SECRET_KEY = 'sk-ant-api03-AbCdEfGhIjKlMnOpQrStUvWxYz0123456789'

const ROOT = 'cc-tap-session-shop-a0000000'
const FIXTURES = path.join(__dirname, 'fixtures')

/** Write every entry of a zip under `dir`, as an unzip tool would */
async function extract(zip: Buffer, dir: string) {
  for (const entry of listZipEntries(zip, 1000)) {
    const target = path.join(dir, ...entry.name.split('/'))
    await fs.mkdir(path.dirname(target), { recursive: true })
    await fs.writeFile(target, readZipEntry(zip, entry, 1e6))
  }
}

const byPath = <T extends { files: { path: string }[] }>(bundle: T): T =>
  ({ ...bundle, files: [...bundle.files].sort((a, b) => a.path.localeCompare(b.path)) })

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
    expect(lib.bundleFilename(bundle)).toBe(`${ROOT}.zip`)
  })

  it('is a zip of one folder: a README, a manifest and the session files as they are', async () => {
    const bundle = (await build())!
    const zip = lib.encodeBundle(bundle)
    const entries = listZipEntries(zip, 1000)
    expect(entries.map(e => e.name)).toEqual([
      `${ROOT}/README.txt`,
      `${ROOT}/manifest.json`,
      ...bundle.files.map(f => `${ROOT}/session/${f.path}`),
    ])
    const read = (name: string) => readZipEntry(zip, entries.find(e => e.name === `${ROOT}/${name}`)!, 1e6).toString('utf8')
    expect(JSON.parse(read('manifest.json'))).toEqual({
      format: 'cc-tap-session-bundle', version: 2, exported_at: bundle.exported_at,
      session: bundle.session, redaction: bundle.redaction,
    })
    expect(read('session/transcript.jsonl')).toBe(bundle.files[0].text)
  })

  it('tells whoever receives it what it is and how to open it', async () => {
    const readme = lib.bundleReadme((await build())!)
    expect(readme).toContain('Deploy the shop')
    expect(readme).toContain('npx cc-tap@latest --open <path>')
    expect(readme).toContain(`${ROOT}.zip`)
    expect(readme).toContain('Node.js 24')
    expect(readme).toContain('Masked 1 secret, 3 e-mail addresses')
    expect(readme).not.toContain('jdoe')
    expect(Math.max(...readme.split('\n').map(l => l.length))).toBeLessThanOrEqual(78)
  })

  it('leaves no secret, e-mail, home path or image in any file', async () => {
    const bundle = (await build())!
    const all = JSON.stringify(bundle) + lib.bundleReadme(bundle)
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
    const file = path.join(tmpDir, `${ROOT}.zip`)
    await fs.writeFile(file, lib.encodeBundle((await build())!))

    expect(isBundleOnDisk(file)).toBe(true)
    expect(isBundleOnDisk('/sessions/abc')).toBe(false)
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

  it('opens from the folder the zip unpacks to, and from the folder "Extract all" wraps it in', async () => {
    await useConfigDir(path.join(tmpDir, 'source'))
    const zip = lib.encodeBundle((await build())!)
    const fromZip = path.join(tmpDir, 'from-zip.zip')
    await fs.writeFile(fromZip, zip)
    const wrapper = path.join(tmpDir, 'extracted')
    await extract(zip, wrapper)

    for (const folder of [path.join(wrapper, ROOT), wrapper]) {
      expect(isBundleOnDisk(folder), folder).toBe(true)
      expect(byPath(readBundle(folder)), folder).toEqual(byPath(readBundle(fromZip)))
    }
    expect(isBundleOnDisk(tmpDir)).toBe(false)
    expect(() => readBundle(tmpDir)).toThrow(/not a cc-tap session bundle/)
  })

  it('still opens a version 1 .cctap file, gzipped or already gunzipped by the browser', async () => {
    await useConfigDir(path.join(tmpDir, 'source'))
    const version1 = JSON.stringify({ ...(await build())!, version: 1 })
    const gzipped = path.join(tmpDir, 'shop-a0000000.cctap')
    const plain = path.join(tmpDir, 'plain.cctap')
    await fs.writeFile(gzipped, gzipSync(version1))
    await fs.writeFile(plain, version1)

    expect(readBundle(gzipped).files).toHaveLength(7)
    expect(readBundle(plain)).toEqual(readBundle(gzipped))
  })

  it('opens a bundle that Finder unpacked and compressed again', () => {
    const bundle = readBundle(path.join(FIXTURES, 'bundle-rezipped-by-finder.zip'))
    expect(bundle.sessionId).toBe(ID)
    expect(bundle.files.map(f => f.path).sort()).toEqual(['subagents/agent-abc123.jsonl', 'transcript.jsonl'])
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
    expect(() => parseBundle(valid({ version: 3 }))).toThrow(/newer cc-tap/)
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

  describe('as a zip or a folder', () => {
    const MANIFEST = JSON.stringify({
      format: 'cc-tap-session-bundle', version: 2, exported_at: '2026-09-25T08:00:00.000Z', session: { id: ID, project: 'shop' },
    })
    const zipOf = (files: Record<string, string>) => zipSync(Object.entries(files).map(([name, data]) => ({ name, data })))
    const good = { 'b/manifest.json': MANIFEST, 'b/session/transcript.jsonl': '{}\n' }

    /** Overwrite one field of the central directory entry of `name`, as a forged archive would */
    function forge(zip: Buffer, name: string, fieldOffset: number, value: number, bytes: 2 | 4) {
      const forged = Buffer.from(zip)
      const entry = forged.lastIndexOf(Buffer.from(name)) - 46
      expect(forged.readUInt32LE(entry)).toBe(0x02014b50)
      if (bytes === 2) forged.writeUInt16LE(value, entry + fieldOffset)
      else forged.writeUInt32LE(value, entry + fieldOffset)
      return forged
    }

    let dir: string
    let n = 0
    async function open(zip: Buffer) {
      const file = path.join(dir, `${n++}.zip`)
      await fs.writeFile(file, zip)
      return readBundle(file)
    }
    beforeAll(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), 'cc-tap-bundle-zip-')) })
    afterAll(async () => { await fs.rm(dir, { recursive: true, force: true }) })

    it('keeps the allowlisted session files of a zip and nothing else', async () => {
      const bundle = await open(zipOf({
        ...good,
        'b/README.txt': 'read me',
        'b/session/../../escape.jsonl': 'x',
        'b/session/subagents/../../x.jsonl': 'x',
        'b/session//etc/passwd': 'x',
        'b/session/settings.json': 'x',
        'b/subagents/agent-ab.jsonl': 'outside session/',
        'other/session/subagents/agent-cd.jsonl': 'another root',
        'b/session/subagents/agent-ab.jsonl': 'first\n',
        'b/session/subagents/agent-ab.jsonl ': 'x',
      }))
      expect(bundle.files).toEqual([
        { path: 'transcript.jsonl', text: '{}\n' },
        { path: 'subagents/agent-ab.jsonl', text: 'first\n' },
      ])
    })

    it('keeps the first of two entries with the same path', async () => {
      const twice = zipSync([
        { name: 'manifest.json', data: MANIFEST },
        { name: 'session/transcript.jsonl', data: 'first\n' },
        { name: 'session/transcript.jsonl', data: 'second\n' },
      ])
      expect((await open(twice)).files).toEqual([{ path: 'transcript.jsonl', text: 'first\n' }])
    })

    it('refuses a zip that is not a bundle, or one from a newer cc-tap', async () => {
      await expect(open(zipOf({ 'notes.txt': 'hello' }))).rejects.toThrow(/not a cc-tap session bundle/)
      await expect(open(zipOf({ 'a/b/manifest.json': MANIFEST, 'a/b/session/transcript.jsonl': '{}\n' }))).rejects.toThrow(/not a cc-tap session bundle/)
      await expect(open(zipOf({ ...good, 'b/manifest.json': 'not json' }))).rejects.toThrow(/not a cc-tap session bundle/)
      await expect(open(zipOf({ ...good, 'b/manifest.json': MANIFEST.replace('"version":2', '"version":3') }))).rejects.toThrow(/newer cc-tap/)
      await expect(open(zipOf({ 'b/manifest.json': MANIFEST }))).rejects.toThrow(/no session transcript/)
    })

    it('refuses an entry larger than it may be, whatever size the zip declares', async () => {
      const huge = MANIFEST.replace('}', `,"pad":"${'0'.repeat(2 * 1024 * 1024)}"}`)
      const bomb = zipOf({ ...good, 'b/manifest.json': huge })
      await expect(open(bomb)).rejects.toThrow(/too large/)
      await expect(open(forge(bomb, 'b/manifest.json', 24, 100, 4))).rejects.toThrow(/too large/)
    })

    it('refuses a forged, encrypted, zip64 or truncated zip', async () => {
      const zip = zipOf(good)
      await expect(open(forge(zip, 'b/session/transcript.jsonl', 24, 2, 4))).rejects.toThrow(/damaged/)
      await expect(open(forge(zip, 'b/session/transcript.jsonl', 16, 0xdeadbeef, 4))).rejects.toThrow(/damaged/)
      await expect(open(forge(zip, 'b/session/transcript.jsonl', 42, zip.length, 4))).rejects.toThrow(/damaged/)
      await expect(open(forge(zip, 'b/session/transcript.jsonl', 8, 0x0801, 2))).rejects.toThrow(/encrypted/)
      await expect(open(forge(zip, 'b/session/transcript.jsonl', 20, 0xffffffff, 4))).rejects.toThrow(/zip64/)
      await expect(open(zip.subarray(0, zip.length - 30))).rejects.toThrow(/damaged/)
      expect(() => listZipEntries(zip, 1)).toThrow(/too many files/)
    })

    it('does not follow a link in a folder', async () => {
      const outside = path.join(dir, 'outside')
      await fs.mkdir(path.join(outside, 'subagents'), { recursive: true })
      await fs.writeFile(path.join(outside, 'transcript.jsonl'), 'private\n')
      await fs.writeFile(path.join(outside, 'subagents', 'agent-ef.jsonl'), 'private\n')

      const folder = path.join(dir, 'folder')
      await fs.mkdir(path.join(folder, 'session'), { recursive: true })
      await fs.writeFile(path.join(folder, 'manifest.json'), MANIFEST)
      await fs.writeFile(path.join(folder, 'session', 'transcript.jsonl'), '{}\n')
      await fs.symlink(path.join(outside, 'subagents'), path.join(folder, 'session', 'subagents'))
      await fs.symlink(path.join(outside, 'transcript.jsonl'), path.join(folder, 'session', 'journal.jsonl'))
      expect(readBundle(folder).files).toEqual([{ path: 'transcript.jsonl', text: '{}\n' }])

      const linked = path.join(dir, 'linked')
      await fs.mkdir(linked)
      await fs.writeFile(path.join(linked, 'manifest.json'), MANIFEST)
      await fs.symlink(outside, path.join(linked, 'session'))
      expect(() => readBundle(linked)).toThrow(/no session transcript/)

      const linkedManifest = path.join(dir, 'linked-manifest')
      await fs.mkdir(linkedManifest)
      await fs.symlink(path.join(folder, 'manifest.json'), path.join(linkedManifest, 'manifest.json'))
      expect(isBundleOnDisk(linkedManifest)).toBe(false)
    })
  })
})
