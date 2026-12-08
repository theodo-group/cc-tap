/** What Wrapped remembers in the browser, in one place.
 *
 *  Storage can be missing (server render) or refuse access (private mode,
 *  blocked site data). Reads then answer null and writes are dropped, so
 *  nothing that calls these can throw: closing the story must always work. */
export const wrappedKeys = {
  seen: (year: number) => `cc-tap:wrapped-seen:${year}`,
  promoDismissed: (year: number) => `cc-tap:wrapped-promo-dismissed:${year}`,
  name: 'cc-tap:wrapped-name',
  muted: 'cc-tap:wrapped-muted',
} as const

const listeners = new Set<() => void>()

export function readWrapped(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function writeWrapped(key: string, value: string): void {
  try {
    localStorage.setItem(key, value)
  } catch {
    // Not stored: the value lasts for this visit only.
  }
  for (const listener of Array.from(listeners)) listener()
}

/** Called after every write made through `writeWrapped`. Returns the unsubscribe function. */
export function subscribeWrapped(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
