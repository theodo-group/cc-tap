/* eslint-disable @typescript-eslint/no-require-imports */

// `cc-tap --open <file>`: open a session bundle a colleague exported from their
// session page. The bundle is unpacked into a throwaway config dir laid out like
// `~/.claude/projects/<project>/`, and the dashboard reads that instead of the
// real one.
//
// The file comes from someone else, so it is treated as untrusted: sizes are
// capped, the session id and every path are checked against the allowlist in
// bundle-paths.js, and nothing is written outside the directory given.

const fs   = require('fs')
const path = require('path')
const zlib = require('zlib')

const { BUNDLE_FORMAT, BUNDLE_VERSION, TRANSCRIPT_PATH, isBundlePath, isSessionId } = require('./bundle-paths')

const MAX_FILE_BYTES  = 256 * 1024 * 1024
// V8 cannot hold a longer string, so a larger bundle could not be parsed anyway
const MAX_JSON_BYTES  = 500 * 1024 * 1024

/** True when `--open` was given a file on disk and not an app path */
function isBundleFile(value) {
  if (typeof value !== 'string' || !value) return false
  try { return fs.statSync(value).isFile() } catch { return false }
}

/** A browser may have gunzipped the download, so both forms are read */
function decode(buffer) {
  const gzipped = buffer.length > 2 && buffer[0] === 0x1f && buffer[1] === 0x8b
  if (!gzipped) return buffer.toString('utf8')
  try {
    return zlib.gunzipSync(buffer, { maxOutputLength: MAX_JSON_BYTES }).toString('utf8')
  } catch (err) {
    if (err && err.code === 'ERR_BUFFER_TOO_LARGE') throw new Error('the bundle is too large to open')
    throw new Error('the file is not a readable cc-tap session bundle')
  }
}

/** Check a parsed bundle and keep only what the allowlist accepts. Throws with a reason a user can act on. */
function parseBundle(data) {
  if (!data || typeof data !== 'object' || data.format !== BUNDLE_FORMAT) {
    throw new Error('the file is not a cc-tap session bundle')
  }
  if (typeof data.version !== 'number' || data.version > BUNDLE_VERSION) {
    throw new Error('the bundle was made by a newer cc-tap: run `npx cc-tap@latest --open <file>`')
  }
  const session = data.session
  if (!session || !isSessionId(session.id)) throw new Error('the bundle names no valid session')
  if (!Array.isArray(data.files)) throw new Error('the bundle holds no files')

  const files = []
  const seen = new Set()
  for (const f of data.files) {
    if (!f || !isBundlePath(f.path) || typeof f.text !== 'string' || seen.has(f.path)) continue
    seen.add(f.path)
    files.push({ path: f.path, text: f.text })
  }
  if (!seen.has(TRANSCRIPT_PATH)) throw new Error('the bundle holds no session transcript')

  return {
    sessionId: session.id,
    project: typeof session.project === 'string' ? session.project.slice(0, 120) : '',
    title: typeof session.title === 'string' ? session.title.slice(0, 200) : '',
    exportedAt: typeof data.exported_at === 'string' && !Number.isNaN(Date.parse(data.exported_at)) ? data.exported_at : '',
    files,
  }
}

function readBundle(filePath) {
  const size = fs.statSync(filePath).size
  if (size > MAX_FILE_BYTES) throw new Error('the bundle is too large to open')
  let data
  try {
    data = JSON.parse(decode(fs.readFileSync(filePath)))
  } catch (err) {
    if (err instanceof SyntaxError) throw new Error('the file is not a cc-tap session bundle')
    throw err
  }
  return parseBundle(data)
}

/** Folder the session sits in under `projects/`: a made-up slug, never the exporter's path */
function projectSlug(project) {
  const name = project.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  return `-shared-${name || 'session'}`
}

/**
 * Write a checked bundle under `configDir` as Claude Code would have, and return
 * the app path of its session page.
 */
function unpackBundle(bundle, configDir) {
  const projectDir = path.join(configDir, 'projects', projectSlug(bundle.project))
  const sessionDir = path.join(projectDir, bundle.sessionId)
  for (const f of bundle.files) {
    const target = f.path === TRANSCRIPT_PATH
      ? path.join(projectDir, `${bundle.sessionId}.jsonl`)
      : path.join(sessionDir, ...f.path.split('/'))
    // The allowlist already rules this out; a second check costs nothing
    if (!target.startsWith(projectDir + path.sep)) continue
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.writeFileSync(target, f.text)
  }
  return `/sessions/${bundle.sessionId}`
}

module.exports = { isBundleFile, parseBundle, readBundle, unpackBundle }
