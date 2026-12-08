export const MASK = '••••••••'

/** Maps whose every value is a credential as often as not: env blocks and HTTP headers */
const SECRET_MAPS = new Set(['env', 'headers'])
const SECRET_KEY = /key|token|secret|passw(or)?d|credential|auth|cookie/i

function mask(value: unknown, secret: boolean): unknown {
  if (typeof value === 'string') return secret ? MASK : value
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
