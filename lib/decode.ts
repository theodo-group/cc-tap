export function slugToPath(slug: string): string {
  return slug.replace(/-/g, '/')
}

export function pathToSlug(path: string): string {
  return path.replace(/\//g, '-')
}

export function projectDisplayName(projectPath: string): string {
  if (!projectPath) return 'Unknown'
  const parts = projectPath.split(/[\\/]/)
  return parts[parts.length - 1] || parts[parts.length - 2] || projectPath
}

export function projectShortPath(projectPath: string): string {
  if (!projectPath) return 'Unknown'
  const parts = projectPath.split(/[\\/]/).filter(Boolean)
  if (parts.length <= 2) return projectPath
  return `.../${parts.slice(-2).join('/')}`
}

function formatTokenMagnitude(n: number): string {
  if (n >= 1_000_000_000) return `${(n / 1_000_000_000).toFixed(1)}B`
  if (n >= 1_000_000)     return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000)         return `${(n / 1_000).toFixed(1)}K`
  return String(n)
}

export function formatTokens(n: number, { signed = false }: { signed?: boolean } = {}): string {
  const sign = n < 0 ? '−' : signed && n > 0 ? '+' : ''
  return `${sign}${formatTokenMagnitude(Math.abs(n))}`
}

export function formatTokensExact(n: number): string {
  return n.toLocaleString()
}

export function formatCost(usd: number): string {
  if (usd === 0) return '$0.00'
  if (usd < 0.01) return `$${usd.toFixed(4)}`
  if (usd < 1)    return `$${usd.toFixed(3)}`
  return `$${usd.toFixed(2)}`
}

const WHOLE_DOLLARS_FROM = 100
const wholeDollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
const dollarsAndCents = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function formatSpend(usd: number): string {
  if (usd > 0 && usd < 0.01) return '<$0.01'
  return Math.abs(usd) >= WHOLE_DOLLARS_FROM ? wholeDollars.format(usd) : dollarsAndCents.format(usd)
}

/** A spend to the cent at every size, so a column of them lines up on the decimal point */
export function formatSpendToCent(usd: number): string {
  if (usd > 0 && usd < 0.01) return '<$0.01'
  return dollarsAndCents.format(usd)
}

export function formatBytes(bytes: number): string {
  if (bytes >= 1_073_741_824) return `${(bytes / 1_073_741_824).toFixed(2)} GB`
  if (bytes >= 1_048_576)     return `${(bytes / 1_048_576).toFixed(2)} MB`
  if (bytes >= 1_024)         return `${(bytes / 1_024).toFixed(1)} KB`
  return `${bytes} B`
}

export function formatDuration(minutes: number): string {
  if (minutes < 1) return '<1m'
  const total = Math.round(minutes)
  if (total < 60) return `${total}m`
  const h = Math.floor(total / 60)
  const m = total % 60
  if (m === 0) return `${h}h`
  return `${h}h ${m}m`
}

export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return count === 1 ? singular : plural
}

export function formatDurationMs(ms: number): string {
  if (ms < 1000) return `${ms}ms`
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`
  return formatDuration(ms / 60_000)
}

export function formatRelativeDate(dateStr: string): string {
  const date = new Date(dateStr)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffDays = Math.floor(diffMs / 86_400_000)
  const diffHours = Math.floor(diffMs / 3_600_000)
  const diffMinutes = Math.floor(diffMs / 60_000)

  if (diffMinutes < 1) return 'just now'
  if (diffMinutes < 60) return `${diffMinutes}m ago`
  if (diffHours < 24) return `${diffHours}h ago`
  if (diffDays === 1) return '1 day ago'
  if (diffDays < 7) return `${diffDays} days ago`
  if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`
  if (diffDays < 365) return `${Math.floor(diffDays / 30)}mo ago`
  return `${Math.floor(diffDays / 365)}y ago`
}

export function formatDate(dateStr: string): string {
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export function formatDateTime(dateStr: string): string {
  return new Date(dateStr).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatTimestamp(ts: number): string {
  return formatDateTime(new Date(ts).toISOString())
}

export function formatPct(value: number, total: number): string {
  if (total === 0) return '0%'
  return `${((value / total) * 100).toFixed(1)}%`
}
