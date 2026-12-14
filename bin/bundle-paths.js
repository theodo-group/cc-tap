// What a session bundle may contain. Shared by the exporter (lib/session-bundle.ts)
// and by `cc-tap --open <bundle>` (bin/session-bundle.js), which writes these
// paths to disk from a file somebody else made: nothing outside this list is
// ever packed or unpacked.
//
// A bundle is a zip with one root folder:
//
//   README.txt                                            how to open it
//   manifest.json                                         format, version, session, what was masked
//   session/…                                             the session's files, listed below
//
// Session paths are `/`-separated and mirror where Claude Code keeps a session's
// files (lib/subagent-files.ts):
//
//   transcript.jsonl                                      the orchestrator
//   subagents/agent-<id>.jsonl|.meta.json                 Agent / Task sub-agents
//   subagents/workflows/wf_<run>/agent-<id>.jsonl|.meta.json
//   subagents/workflows/wf_<run>/journal.jsonl
//   workflows/wf_<run>.json                               run record
//   workflows/scripts/<name>.js                           script of an inline workflow
//
// Version 1 was a single gzipped JSON file, `.cctap`, with the files inline. It
// is still read, never written.

const BUNDLE_FORMAT = 'cc-tap-session-bundle'
const BUNDLE_VERSION = 2
const BUNDLE_EXTENSION = '.zip'
const README_PATH = 'README.txt'
const MANIFEST_PATH = 'manifest.json'
const SESSION_DIR = 'session'
const TRANSCRIPT_PATH = 'transcript.jsonl'

const SESSION_ID_RE = /^[A-Za-z0-9][A-Za-z0-9-]{7,63}$/

const AGENT_FILE = 'agent-[a-f0-9]+\\.(?:jsonl|meta\\.json)'
const RUN = 'wf_[a-z0-9-]{6,}'
const BUNDLE_PATHS = [
  /^transcript\.jsonl$/,
  new RegExp(`^subagents/${AGENT_FILE}$`),
  new RegExp(`^subagents/workflows/${RUN}/(?:${AGENT_FILE}|journal\\.jsonl)$`),
  new RegExp(`^workflows/${RUN}\\.json$`),
  /^workflows\/scripts\/[A-Za-z0-9_-][A-Za-z0-9_.-]*\.js$/,
]

function isBundlePath(value) {
  return typeof value === 'string' && value.length <= 240 && BUNDLE_PATHS.some(re => re.test(value))
}

function isSessionId(value) {
  return typeof value === 'string' && SESSION_ID_RE.test(value)
}

module.exports = {
  BUNDLE_FORMAT, BUNDLE_VERSION, BUNDLE_EXTENSION, README_PATH, MANIFEST_PATH, SESSION_DIR, TRANSCRIPT_PATH,
  isBundlePath, isSessionId,
}
