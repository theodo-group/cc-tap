// A session bundle: one session's transcripts, redacted (lib/bundle-redact.ts)
// and packed into a single file a colleague opens with `cc-tap --open <file>`
// (bin/session-bundle.js). It carries what the session page reads from disk:
// the orchestrator's transcript, the sub-agent and Workflow transcripts, and
// the Workflow records. Raw API captures stay out: they live in the capture
// store, not with the session, and repeat the whole context on every request.

import os from 'os'
import path from 'path'
import { readdir, readFile } from 'fs/promises'
import { gzipSync } from 'zlib'
import { findSessionJSONL } from '@/lib/claude-reader'
import { sessionDir } from '@/lib/subagent-files'
import { projectDisplayName } from '@/lib/decode'
import { createRedactor, type RedactionCounts, type Redactor, type RedactorIdentity } from '@/lib/bundle-redact'

// The allowlist is plain CommonJS shared with the CLI, which unpacks the bundle
// eslint-disable-next-line @typescript-eslint/no-require-imports
const paths = require('../bin/bundle-paths.js') as {
  BUNDLE_FORMAT: string
  BUNDLE_VERSION: number
  BUNDLE_EXTENSION: string
  TRANSCRIPT_PATH: string
  isBundlePath: (value: unknown) => boolean
  isSessionId: (value: unknown) => boolean
}

export interface BundleFile {
  /** relative to the session, `/`-separated: see bin/bundle-paths.js */
  path: string
  text: string
}

export interface SessionBundle {
  format: string
  version: number
  exported_at: string
  session: { id: string; project: string; title?: string }
  /** what the redaction masked, so the exporter can see it did something */
  redaction: RedactionCounts
  files: BundleFile[]
}

/** Redact a JSONL file line by line. A line that is not JSON is redacted as text. */
function redactJSONL(raw: string, redactor: Redactor, onLine?: (line: Record<string, unknown>) => void): string {
  const out: string[] = []
  for (const line of raw.split(/\r?\n/)) {
    if (!line.trim()) continue
    try {
      const parsed = redactor.value(JSON.parse(line))
      if (onLine && parsed && typeof parsed === 'object') onLine(parsed as Record<string, unknown>)
      out.push(JSON.stringify(parsed))
    } catch {
      out.push(redactor.text(line))
    }
  }
  return out.join('\n') + '\n'
}

const RECORD_RE = /^workflows\/[^/]+\.json$/

/**
 * A Workflow record names its script by the absolute path it had on the
 * exporter's disk, which means nothing once the bundle is opened elsewhere. The
 * script is put in the record instead, where the workflow page looks first.
 */
async function inlineScript(record: unknown, sessionFolder: string): Promise<unknown> {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return record
  const { script, scriptPath } = record as { script?: unknown; scriptPath?: unknown }
  if (typeof script === 'string' || typeof scriptPath !== 'string') return record
  const scriptsDir = path.join(sessionFolder, 'workflows', 'scripts')
  const resolved = path.resolve(scriptPath)
  if (!resolved.startsWith(scriptsDir + path.sep)) return record
  try { return { ...record, script: await readFile(resolved, 'utf-8') } } catch { return record }
}

function redactFile(relPath: string, raw: string, redactor: Redactor): string {
  if (relPath.endsWith('.jsonl')) return redactJSONL(raw, redactor)
  if (relPath.endsWith('.json')) {
    try { return JSON.stringify(redactor.value(JSON.parse(raw))) } catch { /* fall through: redact as text */ }
  }
  return redactor.text(raw)
}

/** Every file under `dir`, as `/`-separated paths relative to it */
async function walk(dir: string, prefix = ''): Promise<string[]> {
  let entries
  try { entries = await readdir(dir, { withFileTypes: true }) } catch { return [] }
  const out: string[] = []
  for (const e of entries) {
    const rel = prefix ? `${prefix}/${e.name}` : e.name
    if (e.isDirectory()) out.push(...await walk(path.join(dir, e.name), rel))
    else if (e.isFile()) out.push(rel)
  }
  return out
}

/** The exporter's identity as the OS reports it; either part may be missing in a container */
function localIdentity(): RedactorIdentity {
  let username: string | undefined
  try { username = os.userInfo().username } catch { /* no passwd entry */ }
  return { homeDir: os.homedir(), username }
}

/** Build the bundle of one session, or null when the session has no transcript here */
export async function buildSessionBundle(
  sessionId: string,
  identity: RedactorIdentity = localIdentity(),
): Promise<SessionBundle | null> {
  if (!paths.isSessionId(sessionId)) return null
  const jsonlPath = await findSessionJSONL(sessionId)
  if (!jsonlPath) return null

  const redactor = createRedactor(identity)
  let cwd = ''
  let title = ''
  const transcript = redactJSONL(await readFile(jsonlPath, 'utf-8'), redactor, line => {
    if (!cwd && typeof line.cwd === 'string') cwd = line.cwd
    // ai-title lines repeat as the title is refined; the last one wins
    if (line.type === 'ai-title' && typeof line.aiTitle === 'string') title = line.aiTitle
  })
  const files: BundleFile[] = [{ path: paths.TRANSCRIPT_PATH, text: transcript }]

  const dir = sessionDir(jsonlPath, sessionId)
  for (const rel of (await walk(dir)).sort()) {
    if (!paths.isBundlePath(rel) || rel === paths.TRANSCRIPT_PATH) continue
    try {
      let raw = await readFile(path.join(dir, ...rel.split('/')), 'utf-8')
      if (RECORD_RE.test(rel)) {
        try { raw = JSON.stringify(await inlineScript(JSON.parse(raw), dir)) } catch { /* not JSON: redacted as text */ }
      }
      files.push({ path: rel, text: redactFile(rel, raw, redactor) })
    } catch { /* unreadable: the bundle goes without it */ }
  }

  return {
    format: paths.BUNDLE_FORMAT,
    version: paths.BUNDLE_VERSION,
    exported_at: new Date().toISOString(),
    session: { id: sessionId, project: cwd ? projectDisplayName(cwd) : '', ...(title ? { title } : {}) },
    redaction: redactor.counts,
    files,
  }
}

/** The bytes of the bundle file */
export function encodeBundle(bundle: SessionBundle): Buffer {
  return gzipSync(JSON.stringify(bundle), { level: 6 })
}

/** `<project>-<first 8 of the id>.cctap`, safe as a file name and in a header */
export function bundleFilename(bundle: SessionBundle): string {
  const project = bundle.session.project.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[-.]+|[-.]+$/g, '').slice(0, 40)
  return `${project || 'session'}-${bundle.session.id.slice(0, 8)}${paths.BUNDLE_EXTENSION}`
}
