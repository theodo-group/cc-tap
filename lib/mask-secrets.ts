export const MASK = '••••••••'

/** Maps whose every value is a credential as often as not: env blocks and HTTP headers */
const SECRET_MAPS = new Set(['env', 'headers'])
const SECRET_KEY = /key|token|secret|passw(or)?d|credential|auth|cookie/i
const SECRET_WORD = '[\\w-]*(?:key|token|secret|passw(?:or)?d|credential|auth)[\\w-]*'

const TOKEN_PATTERNS: [RegExp, string][] = [
  [/\b([Bb]earer|Basic)\s+[^\s'"]+/g, `$1 ${MASK}`],
  [/\b(?:sk|pk|rk)-[\w-]{8,}|\bgh[pousr]_\w{8,}|\bgithub_pat_\w{8,}|\bxox[abprs]-[\w-]{8,}|\bAKIA[0-9A-Z]{16}\b|\bAIza[\w-]{20,}/g, MASK],
  [new RegExp(`(--?${SECRET_WORD}(?:=|\\s+))[^\\s'"]+`, 'gi'), `$1${MASK}`],
  [new RegExp(`(\\b${SECRET_WORD}(?:=|:\\s+))(?![Bb]earer\\s|Basic\\s)[^\\s&'"]+`, 'gi'), `$1${MASK}`],
  [/(:\/\/[^\s:/@]+:)[^\s@/]+@/g, `$1${MASK}@`],
  [/\b(?=[A-Za-z0-9+_-]*\d)(?=[A-Za-z0-9+_-]*[A-Za-z])[A-Za-z0-9+_-]{32,}={0,2}/g, MASK],
]

/** A string with every credential-shaped run replaced, for values whose key says nothing, such as permission rules and hook commands */
export function redactTokens(text: string): string {
  return TOKEN_PATTERNS.reduce((out, [pattern, replacement]) => out.replace(pattern, replacement), text)
}

function mask(value: unknown, secret: boolean): unknown {
  if (typeof value === 'string') return secret ? MASK : redactTokens(value)
  if (Array.isArray(value)) return value.map(v => mask(v, secret))
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [
        k,
        SECRET_MAPS.has(k) ? maskEvery(v) : mask(v, secret || SECRET_KEY.test(k)),
      ]),
    )
  }
  return value
}

function maskEvery(value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return mask(value, true)
  return Object.fromEntries(Object.keys(value).map(k => [k, MASK]))
}

/** Settings as safe to serve: the keys stay readable, credential-shaped values don't */
export function maskSecrets(settings: Record<string, unknown>): Record<string, unknown> {
  return mask(settings, false) as Record<string, unknown>
}

/** One setting as safe to serve, judged by every key on its path */
export function maskSettingValue(path: string[], value: unknown): unknown {
  const secret = path.some(k => SECRET_MAPS.has(k) || SECRET_KEY.test(k))
  return mask(value, secret)
}
