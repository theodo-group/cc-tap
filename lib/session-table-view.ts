export const SESSIONS_VIEW_KEY = 'cc-tap:sessions-view'

export const OPTIONAL_COLUMNS = ['active', 'messages', 'tool_calls', 'tokens', 'cost', 'flags'] as const
export type OptionalColumn = (typeof OPTIONAL_COLUMNS)[number]

export interface SessionTableView {
  columns: Record<OptionalColumn, boolean>
  /** null follows the browser's locale */
  hour24: boolean | null
}

export const DEFAULT_SESSION_TABLE_VIEW: SessionTableView = {
  columns: { active: true, messages: true, tool_calls: false, tokens: true, cost: true, flags: true },
  hour24: null,
}

export function parseSessionTableView(raw: string | null): SessionTableView {
  if (!raw) return DEFAULT_SESSION_TABLE_VIEW
  try {
    const stored = JSON.parse(raw) as { columns?: Record<string, unknown>; hour24?: unknown } | null
    const columns = { ...DEFAULT_SESSION_TABLE_VIEW.columns }
    for (const column of OPTIONAL_COLUMNS) {
      const shown = stored?.columns?.[column]
      if (typeof shown === 'boolean') columns[column] = shown
    }
    return { columns, hour24: typeof stored?.hour24 === 'boolean' ? stored.hour24 : null }
  } catch {
    return DEFAULT_SESSION_TABLE_VIEW
  }
}

export function localeUses24Hour(locale?: string): boolean {
  const cycle = new Intl.DateTimeFormat(locale, { hour: 'numeric' }).resolvedOptions().hourCycle
  return cycle === 'h23' || cycle === 'h24'
}

export function formatTimeOfDay(iso: string, hour24: boolean): string {
  return new Date(iso).toLocaleTimeString('en-US', { hour: hour24 ? '2-digit' : 'numeric', minute: '2-digit', hourCycle: hour24 ? 'h23' : 'h12' })
}

export function formatDayAndTime(iso: string, hour24: boolean): string {
  return new Date(iso).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: hour24 ? '2-digit' : 'numeric', minute: '2-digit', hourCycle: hour24 ? 'h23' : 'h12' })
}

const listeners = new Set<() => void>()

export function readSessionTableView(): string | null {
  try {
    return localStorage.getItem(SESSIONS_VIEW_KEY)
  } catch {
    return null
  }
}

export function writeSessionTableView(view: SessionTableView): void {
  try {
    localStorage.setItem(SESSIONS_VIEW_KEY, JSON.stringify(view))
  } catch {
  }
  for (const listener of Array.from(listeners)) listener()
}

export function subscribeSessionTableView(listener: () => void): () => void {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}
