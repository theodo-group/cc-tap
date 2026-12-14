// A session bundle: one session's transcripts, redacted (lib/bundle-redact.ts)
// and packed into a zip a colleague opens with `cc-tap --open <bundle>`
// (bin/session-bundle.js). It carries what the session page reads from disk:
// the orchestrator's transcript, the sub-agent and Workflow transcripts, and
// the Workflow records, next to a README that says how to open it. Raw API
// captures stay out: they live in the capture store, not with the session, and
// repeat the whole context on every request.

import os from 'os'
import path from 'path'
import { readdir, readFile } from 'fs/promises'
import { findSessionJSONL } from '@/lib/claude-reader'
import { sessionDir } from '@/lib/subagent-files'
import { projectDisplayName } from '@/lib/decode'
import {
  createRedactor, maskedSummary, type RedactionCounts, type Redactor, type RedactorIdentity,
} from '@/lib/bundle-redact'

// The allowlist and the zip format are plain CommonJS shared with the CLI, which unpacks the bundle
// eslint-disable-next-line @typescript-eslint/no-require-imports
const paths = require('../bin/bundle-paths.js') as {
  BUNDLE_FORMAT: string
  BUNDLE_VERSION: number
  BUNDLE_EXTENSION: string
  README_PATH: string
  MANIFEST_PATH: string
  SESSION_DIR: string
  TRANSCRIPT_PATH: string
  isBundlePath: (value: unknown) => boolean
  isSessionId: (value: unknown) => boolean
}
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { zipSync } = require('../bin/zip.js') as {
  zipSync: (files: { name: string; data: string }[], modified?: Date) => Buffer
}

export interface BundleFile {
  /** relative to the session, `/`-separated: see bin/bundle-paths.js */
  path: string
  text: string
}

/** `manifest.json` in the bundle */
export interface BundleManifest {
  format: string
  version: number
  exported_at: string
  session: { id: string; project: string; title?: string }
  /** what the redaction masked, so the exporter can see it did something */
  redaction: RedactionCounts
}

export interface SessionBundle extends BundleManifest {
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

const PACKAGE_PAGE = 'https://www.npmjs.com/package/cc-tap'

/** `cc-tap-session-<project>-<first 8 of the id>`: the bundle's root folder, safe as a file name and in a header */
function bundleName(bundle: BundleManifest): string {
  const project = bundle.session.project.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[-.]+|[-.]+$/g, '').slice(0, 40)
  return ['cc-tap-session', project, bundle.session.id.slice(0, 8)].filter(Boolean).join('-')
}

export function bundleFilename(bundle: BundleManifest): string {
  return `${bundleName(bundle)}${paths.BUNDLE_EXTENSION}`
}

const oneLine = (value: string) => value.replace(/\s+/g, ' ').trim()

/** What the recipient reads first: what the bundle is and how to open it */
export function bundleReadme(bundle: BundleManifest): string {
  const { session } = bundle
  const facts = [
    session.title && `Session    ${oneLine(session.title).slice(0, 64)}`,
    session.project && `Project    ${oneLine(session.project)}`,
    `Exported   ${bundle.exported_at.slice(0, 16).replace('T', ' ')} UTC`,
    `Id         ${session.id}`,
  ].filter(Boolean)

  return `A Claude Code session, shared with cc-tap
=========================================

${facts.join('\n')}


HOW TO OPEN IT

You need Node.js 24 or newer (https://nodejs.org). In a terminal, run:

    npx cc-tap@latest --open <path>

<path> is this folder, or the zip it came in:

    ${bundleFilename(bundle)}

To fill it in, type the command up to "--open ", then drag the folder or
the zip into the terminal window.

cc-tap opens in your browser on this session, with its replay, agents,
context and costs. It runs on your machine: nothing is uploaded, your own
Claude Code history is not read, and the copy cc-tap unpacks is deleted
when you stop it.


WHAT IS IN THIS FOLDER

${paths.README_PATH.padEnd(15)}this file
${paths.MANIFEST_PATH.padEnd(15)}which session this is, and what was masked
${`${paths.SESSION_DIR}/`.padEnd(15)}the transcripts of the session, of its sub-agents and of its
               workflow runs, as Claude Code wrote them: one JSON object
               per line. Raw API captures are not included.


WHAT WAS MASKED

${maskedSummary(bundle.redaction)}

Before the export, cc-tap masked API keys, tokens and passwords that
match a known pattern, e-mail addresses, and the home directory and user
name of the person who exported it. Images and other attachments were
removed.

Prompts, code, file contents and command output are readable, and a
secret with no recognisable shape is not caught. Pass this on only to
someone who may see the project.


cc-tap: ${PACKAGE_PAGE}
`
}

/** The bytes of the bundle: a zip of one folder holding the README, the manifest and the session's files */
export function encodeBundle(bundle: SessionBundle): Buffer {
  const { files, ...manifest } = bundle
  const root = bundleName(bundle)
  return zipSync([
    { name: `${root}/${paths.README_PATH}`, data: bundleReadme(bundle) },
    { name: `${root}/${paths.MANIFEST_PATH}`, data: JSON.stringify(manifest, null, 2) + '\n' },
    ...files.map(f => ({ name: `${root}/${paths.SESSION_DIR}/${f.path}`, data: f.text })),
  ], new Date(bundle.exported_at))
}
