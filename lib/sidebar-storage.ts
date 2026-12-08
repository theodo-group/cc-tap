import type { PageOverrides } from '@/lib/nav-pages'

export const SIDEBAR_PAGES_KEY = 'cc-tap:sidebar-pages'

const listeners = new Set<() => void>()

export function readSidebarPages(): string | null {
  try {
    return localStorage.getItem(SIDEBAR_PAGES_KEY)
  } catch {
    return null
  }
}

export function writeSidebarPages(overrides: PageOverrides): void {
  try {
    if (Object.keys(overrides).length === 0) localStorage.removeItem(SIDEBAR_PAGES_KEY)
    else localStorage.setItem(SIDEBAR_PAGES_KEY, JSON.stringify(overrides))
  } catch {
  }
  for (const listener of Array.from(listeners)) listener()
}

export function subscribeSidebarPages(listener: () => void): () => void {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}
