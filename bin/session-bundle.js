/* eslint-disable @typescript-eslint/no-require-imports */

// `cc-tap --open <bundle>`: open a session bundle a colleague exported from their
// session page. It is given as the zip, as the folder the zip unpacks to, or as
// a version 1 `.cctap` file. The bundle is unpacked into a throwaway config dir
// laid out like `~/.claude/projects/<project>/`, and the dashboard reads that
// instead of the real one.
//
// The bundle comes from someone else, so it is treated as untrusted: sizes are
// capped, the session id and every path are checked against the allowlist in
// bundle-paths.js, links in a folder are not followed, and nothing is written
// outside the directory given.

const fs   = require('fs')
const path = require('path')
const zlib = require('zlib')

const {
  BUNDLE_FORMAT, BUNDLE_VERSION, MANIFEST_PATH, SESSION_DIR, TRANSCRIPT_PATH, isBundlePath, isSessionId,
} = require('./bundle-paths')
const { isZip, listZipEntries, readZipEntry } = require('./zip')

const MAX_FILE_BYTES     = 256 * 1024 * 1024
// V8 cannot hold a longer string, so a larger file could not be parsed anyway
const MAX_UNPACKED_BYTES = 500 * 1024 * 1024
const MAX_MANIFEST_BYTES = 1024 * 1024
const MAX_ENTRIES        = 20000
const DEEPEST_SESSION_FOLDER = 4

const notABundle = () => new Error('the file is not a cc-tap session bundle')
const tooLarge   = () => new Error('the bundle is too large to open')

function isRegularFile(file) {
  try { return fs.lstatSync(file).isFile() } catch { return false }
}

function isRealDirectory(dir) {
  try { return fs.lstatSync(dir).isDirectory() } catch { return false }
}

/** The folder holding the manifest: the one given, or the single one inside it that "Extract all" adds */
function bundleRoot(dir) {
  if (isRegularFile(path.join(dir, MANIFEST_PATH))) return dir
  let entries
  try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch { return null }
  const inside = entries
    .filter(e => e.isDirectory())
    .map(e => path.join(dir, e.name))
    .filter(sub => isRegularFile(path.join(sub, MANIFEST_PATH)))
  return inside.length === 1 ? inside[0] : null
}

/** True when `--open` was given a bundle on disk and not an app path */
function isBundleOnDisk(value) {
  if (typeof value !== 'string' || !value) return false
  try {
    const stat = fs.statSync(value)
    return stat.isFile() || (stat.isDirectory() && bundleRoot(value) !== null)
  } catch { return false }
}

function parseJSON(text) {
  try { return JSON.parse(text) } catch { throw notABundle() }
}

function checkHeader(data) {
  if (!data || typeof data !== 'object' || data.format !== BUNDLE_FORMAT) throw notABundle()
  if (typeof data.version !== 'number' || data.version > BUNDLE_VERSION) {
    throw new Error('the bundle was made by a newer cc-tap: run `npx cc-tap@latest --open <bundle>`')
  }
  if (!data.session || !isSessionId(data.session.id)) throw new Error('the bundle names no valid session')
}

/** Check a bundle read from disk and keep only what the allowlist accepts. Throws with a reason a user can act on. */
function parseBundle(data) {
  checkHeader(data)
  if (!Array.isArray(data.files)) throw new Error('the bundle holds no files')

  const files = []
  const seen = new Set()
  for (const f of data.files) {
    if (!f || !isBundlePath(f.path) || typeof f.text !== 'string' || seen.has(f.path)) continue
    seen.add(f.path)
    files.push({ path: f.path, text: f.text })
  }
  if (!seen.has(TRANSCRIPT_PATH)) throw new Error('the bundle holds no session transcript')

  const { session } = data
  return {
    sessionId: session.id,
    project: typeof session.project === 'string' ? session.project.slice(0, 120) : '',
    title: typeof session.title === 'string' ? session.title.slice(0, 200) : '',
    exportedAt: typeof data.exported_at === 'string' && !Number.isNaN(Date.parse(data.exported_at)) ? data.exported_at : '',
    files,
  }
}

/** A browser may have gunzipped a version 1 download, so both forms are read */
function readVersion1(buffer) {
  const gzipped = buffer.length > 2 && buffer[0] === 0x1f && buffer[1] === 0x8b
  if (!gzipped) return parseJSON(buffer.toString('utf8'))
  let text
  try {
    text = zlib.gunzipSync(buffer, { maxOutputLength: MAX_UNPACKED_BYTES }).toString('utf8')
  } catch (err) {
    if (err && err.code === 'ERR_BUFFER_TOO_LARGE') throw tooLarge()
    throw new Error('the file is not a readable cc-tap session bundle')
  }
  return parseJSON(text)
}

/** The manifest at the top of the zip, or one folder down: where our export and a re-zipped folder put it */
function manifestEntry(entries) {
  const depth = e => e.name.split('/').length
  return entries
    .filter(e => e.name === MANIFEST_PATH
      || (depth(e) === 2 && e.name.endsWith(`/${MANIFEST_PATH}`) && !e.name.startsWith('__MACOSX/')))
    .sort((a, b) => depth(a) - depth(b))[0]
}

function readZip(buffer) {
  const entries = listZipEntries(buffer, MAX_ENTRIES)
  const manifestAt = manifestEntry(entries)
  if (!manifestAt) throw notABundle()
  const manifest = parseJSON(readZipEntry(buffer, manifestAt, MAX_MANIFEST_BYTES).toString('utf8'))
  checkHeader(manifest)

  const sessionPrefix = `${manifestAt.name.slice(0, -MANIFEST_PATH.length)}${SESSION_DIR}/`
  const files = []
  let budget = MAX_UNPACKED_BYTES
  for (const entry of entries) {
    if (!entry.name.startsWith(sessionPrefix)) continue
    const rel = entry.name.slice(sessionPrefix.length)
    if (!isBundlePath(rel)) continue
    const data = readZipEntry(buffer, entry, budget)
    budget -= data.length
    files.push({ path: rel, text: data.toString('utf8') })
  }
  return { ...manifest, files }
}

function readFileCapped(file, maxBytes) {
  if (fs.lstatSync(file).size > maxBytes) throw tooLarge()
  return fs.readFileSync(file)
}

/** The allowlisted files under `dir`, as `/`-separated paths. A link is neither a file nor a folder here. */
function listSessionFiles(dir, prefix = '', depth = 0, counter = { entries: 0 }) {
  if (depth > DEEPEST_SESSION_FOLDER) return []
  let entries
  try { entries = fs.readdirSync(dir, { withFileTypes: true }) } catch { return [] }
  const out = []
  for (const e of entries) {
    if (++counter.entries > MAX_ENTRIES) throw new Error('the bundle holds too many files')
    const rel = prefix ? `${prefix}/${e.name}` : e.name
    if (e.isDirectory()) out.push(...listSessionFiles(path.join(dir, e.name), rel, depth + 1, counter))
    else if (e.isFile() && isBundlePath(rel)) out.push(rel)
  }
  return out
}

function readFolder(dir) {
  const root = bundleRoot(dir)
  if (!root) throw notABundle()
  const manifest = parseJSON(readFileCapped(path.join(root, MANIFEST_PATH), MAX_MANIFEST_BYTES).toString('utf8'))
  checkHeader(manifest)

  const sessionDir = path.join(root, SESSION_DIR)
  const files = []
  let budget = MAX_UNPACKED_BYTES
  for (const rel of isRealDirectory(sessionDir) ? listSessionFiles(sessionDir) : []) {
    const data = readFileCapped(path.join(sessionDir, ...rel.split('/')), budget)
    budget -= data.length
    files.push({ path: rel, text: data.toString('utf8') })
  }
  return { ...manifest, files }
}

/** Read and check a bundle given as its zip, its unpacked folder or a version 1 file */
function readBundle(target) {
  const stat = fs.statSync(target)
  if (stat.isDirectory()) return parseBundle(readFolder(target))
  if (stat.size > MAX_FILE_BYTES) throw tooLarge()
  const buffer = fs.readFileSync(target)
  return parseBundle(isZip(buffer) ? readZip(buffer) : readVersion1(buffer))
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

module.exports = { isBundleOnDisk, parseBundle, readBundle, unpackBundle }
