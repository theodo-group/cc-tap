// Redaction for a session bundle (lib/session-bundle.ts): one session's
// transcripts, handed to a colleague.
//
// A Team export (lib/redact.ts) keeps numbers and drops every word. A bundle is
// the opposite trade: the colleague has to read the session, so prompts, code
// and tool output stay, and what is masked is what nobody needs in order to
// read it:
//
//   - credentials, found by their shape (provider key formats, private key
//     blocks, bearer tokens, passwords in URLs) or by their name (`API_KEY=…`,
//     `"password": "…"`);
//   - e-mail addresses;
//   - the exporter's home directory and user name, in paths and elsewhere;
//   - images and other base64 attachments, which cannot be scanned at all.
//
// It is pattern matching, so it is a safety net and not a guarantee: a secret
// with no recognisable shape or name gets through. The UI says so.

export interface RedactionCounts {
  secrets: number
  emails: number
  home_paths: number
  attachments: number
}

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`

/** One sentence on what a redaction masked, for the exporter and for the bundle's README */
export function maskedSummary(counts: RedactionCounts): string {
  const parts = [
    counts.secrets > 0 && plural(counts.secrets, 'secret'),
    counts.emails > 0 && plural(counts.emails, 'e-mail address', 'e-mail addresses'),
    counts.home_paths > 0 && plural(counts.home_paths, 'home path'),
    counts.attachments > 0 && plural(counts.attachments, 'attachment'),
  ].filter(Boolean)
  return parts.length > 0 ? `Masked ${parts.join(', ')}.` : 'Nothing matched the redaction patterns.'
}

export interface RedactorIdentity {
  /** the exporter's home directory, e.g. os.homedir() */
  homeDir?: string
  /** the exporter's login, e.g. os.userInfo().username */
  username?: string
}

export interface Redactor {
  /** Redact one piece of free text */
  text(value: string): string
  /** Redact every string in a JSON value, keys included */
  value<T>(value: T): T
  counts: RedactionCounts
}

export const SECRET = '[redacted secret]'
export const EMAIL = '[redacted email]'
export const ATTACHMENT = '[attachment removed from the shared bundle]'
const USER = 'user'

// Credentials recognisable by their own shape
const SECRET_SHAPES: RegExp[] = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /\bsk-[A-Za-z0-9_-]{20,}/g,                                   // Anthropic, OpenAI
  /\bgh[pousr]_[A-Za-z0-9]{30,}/g,                              // GitHub
  /\bgithub_pat_[A-Za-z0-9_]{22,}/g,
  /\bglpat-[A-Za-z0-9_-]{20,}/g,                                // GitLab
  /\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g,                             // AWS access key id
  /\bxox[abeprs]-[A-Za-z0-9-]{10,}/g,                           // Slack
  /\bAIza[0-9A-Za-z_-]{35}/g,                                   // Google
  /\b(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{16,}/g,             // Stripe
  /\bnpm_[A-Za-z0-9]{36}\b/g,
  /\beyJ[A-Za-z0-9_-]{8,}\.eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g, // JWT
]

const AUTH_SCHEME = /\b(Bearer|Basic|token)(\s+)([A-Za-z0-9._~+/=-]{16,})/g
const URL_CREDENTIALS = /\b([a-z][a-z0-9+.-]{1,20}:\/\/)[^\s/:@"'`]+:[^\s/@"'`]+@/gi

// A value assigned to something named like a credential: `API_KEY=…`,
// `password: "…"`, `"client_secret": "…"`
const SECRET_NAME = '(?:secret|token|passw(?:or)?d|api[_-]?key|private[_-]?key|access[_-]?key|credentials?)'
const SECRET_ASSIGNMENT = new RegExp(
  `(${SECRET_NAME}[A-Za-z0-9_-]{0,40}["']?\\s*[=:]\\s*["']?)([^\\s"'\`,;&)]{8,})`, 'gi',
)
const SECRET_KEY = new RegExp(SECRET_NAME, 'i')
// What follows a credential name in code without being a credential: a
// reference (`$TOKEN`, `process.env.X`, `config.apiKey`), a number
// (`max_tokens: 4096`), a literal or a type (`token: undefined`), a call or a
// generic (`getToken(req`, `Promise<string>`)
const NOT_A_VALUE = new RegExp([
  '^(?:\\$|\\{|<|\\[|\\*{3})',
  '^[0-9.,_]+$',
  '^(?:undefined|null|none|nil|true|false|string|number|boolean|required|optional|redacted|changeme|example|placeholder)\\b',
  '^[A-Za-z_$][\\w$]*(?:\\??\\.[A-Za-z_$][\\w$]*)+$',
  '[(<[{]',
].join('|'), 'i')

// The lookbehind starts a match at the head of a run only, so a long blob is read once
const EMAIL_RE = /(?<![A-Za-z0-9._%+-])[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g
const NOT_AN_EMAIL = /^git@|\.(?:png|jpe?g|gif|svg|webp|ico)$/i

const UNIX_HOME = /\/(Users|home)\/([^/\s"'`:;,<>|*?\\()[\]{}]+)/g
const WINDOWS_HOME = /\b([A-Za-z]:\\{1,2}Users\\{1,2})([^\\/\s"'`:;,<>|*?()[\]{}]+)/g
const SHARED_HOMES = new Set([USER, 'Shared', 'Public', 'Default'])

// Logins that are also ordinary words: replacing them everywhere would mangle the text
const COMMON_LOGINS = new Set([
  'root', 'admin', 'administrator', 'user', 'users', 'home', 'node', 'ubuntu', 'debian', 'runner',
  'dev', 'developer', 'test', 'guest', 'claude', 'code', 'work', 'docker', 'vscode', 'codespace',
])

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** With no name to go by, a token is told from a word by its mix of letters and digits */
const looksLikeToken = (v: string) => /[A-Za-z]/.test(v) && /[0-9]/.test(v)
/** A value under a credential name is one unless it reads as code: a passphrase has no digit */
const isNamedSecret = (v: string) => !NOT_A_VALUE.test(v)

export function createRedactor(identity: RedactorIdentity = {}): Redactor {
  const counts: RedactionCounts = { secrets: 0, emails: 0, home_paths: 0, attachments: 0 }

  const login = identity.username?.trim() ?? ''
  const loginRe = login.length >= 3 && !COMMON_LOGINS.has(login.toLowerCase())
    ? new RegExp(`(?<![A-Za-z0-9])${escapeRegExp(login)}(?![A-Za-z0-9])`, 'gi')
    : null
  // A home directory outside /Users and /home (a custom $HOME, a network drive)
  const home = identity.homeDir?.replace(/[\\/]+$/, '') ?? ''
  const customHomeRe = home.length > 3 && !/^(?:\/(?:Users|home)\/|[A-Za-z]:\\Users\\)/.test(home)
    ? new RegExp(escapeRegExp(home), 'g')
    : null

  function text(input: string): string {
    if (input.length < 3) return input
    let s = input

    for (const re of SECRET_SHAPES) {
      s = s.replace(re, () => { counts.secrets++; return SECRET })
    }
    s = s.replace(AUTH_SCHEME, (m, scheme: string, gap: string, value: string) => {
      if (!looksLikeToken(value)) return m
      counts.secrets++
      return `${scheme}${gap}${SECRET}`
    })
    s = s.replace(URL_CREDENTIALS, (_m, scheme: string) => { counts.secrets++; return `${scheme}${SECRET}@` })
    s = s.replace(SECRET_ASSIGNMENT, (m, name: string, value: string) => {
      if (!isNamedSecret(value)) return m
      counts.secrets++
      return `${name}${SECRET}`
    })

    s = s.replace(EMAIL_RE, m => {
      if (NOT_AN_EMAIL.test(m)) return m
      counts.emails++
      return EMAIL
    })

    if (customHomeRe) s = s.replace(customHomeRe, () => { counts.home_paths++; return `/home/${USER}` })
    s = s.replace(UNIX_HOME, (m, root: string, name: string) => {
      if (SHARED_HOMES.has(name)) return m
      counts.home_paths++
      return `/${root}/${USER}`
    })
    s = s.replace(WINDOWS_HOME, (m, root: string, name: string) => {
      if (SHARED_HOMES.has(name)) return m
      counts.home_paths++
      return `${root}${USER}`
    })
    // What is left of the login: project slugs (`-Users-jane-code`), `ls -l` owners, prompts
    if (loginRe) s = s.replace(loginRe, USER)
    return s
  }

  function value<T>(input: T, key?: string): T {
    if (typeof input === 'string') {
      // A thinking block's signature is opaque base64: nothing to find, and random matches to avoid
      if (key === 'signature') return input
      if (key && SECRET_KEY.test(key) && input.length >= 8 && isNamedSecret(input)) {
        counts.secrets++
        return SECRET as T
      }
      return text(input) as T
    }
    if (Array.isArray(input)) return input.map(v => value(v)) as T
    if (input && typeof input === 'object') {
      const obj = input as Record<string, unknown>
      // An image or a document block: nothing in it can be checked, so it goes
      const source = obj.source as { type?: unknown } | undefined
      if (source && typeof source === 'object' && source.type === 'base64') {
        counts.attachments++
        return { type: 'text', text: ATTACHMENT } as T
      }
      const out: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(obj)) out[text(k)] = value(v, k)
      return out as T
    }
    return input
  }

  return { text, value: v => value(v), counts }
}
