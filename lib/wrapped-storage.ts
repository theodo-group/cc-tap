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
  }
  for (const listener of Array.from(listeners)) listener()
}

export function subscribeWrapped(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
