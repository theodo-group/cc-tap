import net from 'node:net'

export interface GuardedRequest {
  method: string
  pathname: string
  host: string | null
  origin: string | null
}

export interface GuardOptions {
  /** CC_LENS_ALLOWED_HOSTS: extra hostnames, or `*` for any */
  allowedHosts: string[]
  /** This machine's own names, as LAN clients may type them */
  machineNames: string[]
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/** Authenticated by its own bearer token, and pushed to by teammates under whatever name they know the hub by */
const HOST_AGNOSTIC_PATHS = new Set(['/api/team/push'])

export function parseAllowedHosts(value: string | undefined): string[] {
  return (value ?? '').split(',').map(h => h.trim().toLowerCase()).filter(Boolean)
}

export function machineNames(hostname: string): string[] {
  const name = hostname.trim().toLowerCase()
  if (!name) return []
  const short = name.endsWith('.local') ? name.slice(0, -'.local'.length) : name
  return [...new Set([name, short, `${short}.local`])]
}

function hostnameOf(host: string): string | null {
  try {
    return new URL(`http://${host}`).hostname
  } catch {
    return null
  }
}

function isExplicitlyAllowed(hostname: string, options: GuardOptions): boolean {
  return options.allowedHosts.includes('*') || options.allowedHosts.includes(hostname)
}

function isAllowedHostname(hostname: string, options: GuardOptions): boolean {
  return (
    hostname === 'localhost' ||
    hostname.endsWith('.localhost') ||
    net.isIP(hostname.replace(/^\[|\]$/g, '')) !== 0 ||
    options.machineNames.includes(hostname) ||
    isExplicitlyAllowed(hostname, options)
  )
}

/**
 * Why the request must be refused, or null to let it through.
 *
 * The Host check stops DNS rebinding: a page on evil.example that re-points its
 * own name at 127.0.0.1 reaches cc-tap as same-origin, but still says
 * `Host: evil.example`. The Origin check stops cross-site writes, which a
 * browser sends (and lets take effect) without asking cc-tap first.
 */
export function rejectRequest(req: GuardedRequest, options: GuardOptions): string | null {
  if (HOST_AGNOSTIC_PATHS.has(req.pathname)) return null

  const host = req.host?.toLowerCase() ?? ''
  const hostname = hostnameOf(host)
  if (!hostname) return 'Missing or malformed Host header.'
  if (!isAllowedHostname(hostname, options)) {
    return `Host "${hostname}" is not allowed. To reach cc-tap by that name, add it to CC_LENS_ALLOWED_HOSTS.`
  }

  if (SAFE_METHODS.has(req.method.toUpperCase()) || req.origin === null) return null

  let origin: URL
  try {
    origin = new URL(req.origin)
  } catch {
    return 'Cross-origin writes are not allowed.'
  }
  if (origin.host === host) return null
  if (isExplicitlyAllowed(origin.hostname, options)) return null
  return 'Cross-origin writes are not allowed.'
}
