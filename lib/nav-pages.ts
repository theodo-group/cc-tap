export interface NavPage {
  href: string
  label: string
  shownByDefault: boolean
}

export interface NavGroup {
  label: string
  pages: NavPage[]
}

export type PageOverrides = Record<string, boolean>

export const WRAPPED_HREF = '/wrapped'

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Sessions',
    pages: [
      { href: '/sessions', label: 'Sessions', shownByDefault: true },
      { href: '/live', label: 'Live', shownByDefault: true },
      { href: '/projects', label: 'Projects', shownByDefault: true },
      { href: '/history', label: 'History', shownByDefault: false },
    ],
  },
  {
    label: 'Stats',
    pages: [
      { href: '/costs', label: 'Costs', shownByDefault: true },
      { href: '/usage', label: 'Usage', shownByDefault: true },
      { href: '/activity', label: 'Activity', shownByDefault: false },
      { href: '/tools', label: 'Tools', shownByDefault: false },
      { href: '/insights', label: 'Insights', shownByDefault: false },
      { href: WRAPPED_HREF, label: 'Wrapped', shownByDefault: false },
    ],
  },
  {
    label: 'Claude Code',
    pages: [
      { href: '/workspace', label: 'Workspace', shownByDefault: true },
      { href: '/plans', label: 'Plans', shownByDefault: false },
      { href: '/tasks', label: 'Tasks', shownByDefault: false },
      { href: '/memory', label: 'Memory', shownByDefault: false },
    ],
  },
  {
    label: 'Share',
    pages: [
      { href: '/team', label: 'Team', shownByDefault: true },
      { href: '/export', label: 'Export', shownByDefault: false },
    ],
  },
]

export const OVERVIEW_PAGE = { href: '/', label: 'Overview' }
export const SETTINGS_PAGE = { href: '/settings', label: 'Settings' }

export const NAV_PAGES: NavPage[] = NAV_GROUPS.flatMap(group => group.pages)

export function parsePageOverrides(raw: string | null): PageOverrides {
  if (!raw) return {}
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return {}
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
  const overrides: PageOverrides = {}
  for (const page of NAV_PAGES) {
    const value = (parsed as Record<string, unknown>)[page.href]
    if (typeof value === 'boolean') overrides[page.href] = value
  }
  return overrides
}

export function isShownByDefault(page: NavPage, wrappedInSeason: boolean): boolean {
  return page.href === WRAPPED_HREF ? wrappedInSeason : page.shownByDefault
}

export function isPageShown(page: NavPage, overrides: PageOverrides, wrappedInSeason: boolean): boolean {
  return overrides[page.href] ?? isShownByDefault(page, wrappedInSeason)
}

export function withPageShown(
  overrides: PageOverrides,
  page: NavPage,
  shown: boolean,
  wrappedInSeason: boolean,
): PageOverrides {
  const next = { ...overrides }
  if (shown === isShownByDefault(page, wrappedInSeason)) delete next[page.href]
  else next[page.href] = shown
  return next
}

export function splitNav(
  overrides: PageOverrides,
  wrappedInSeason: boolean,
): { groups: NavGroup[]; more: NavPage[] } {
  const shown = (page: NavPage) => isPageShown(page, overrides, wrappedInSeason)
  return {
    groups: NAV_GROUPS
      .map(group => ({ label: group.label, pages: group.pages.filter(shown) }))
      .filter(group => group.pages.length > 0),
    more: NAV_PAGES.filter(page => !shown(page)),
  }
}

export interface MoreToggleState {
  opened: boolean
  closedAt: string | null
}

export function isMoreShown(state: MoreToggleState, pathname: string, more: NavPage[]): boolean {
  if (state.opened) return true
  return state.closedAt !== pathname && more.some(page => page.href === pathname)
}

export function toggleMore(state: MoreToggleState, pathname: string, more: NavPage[]): MoreToggleState {
  return isMoreShown(state, pathname, more)
    ? { opened: false, closedAt: pathname }
    : { opened: true, closedAt: null }
}
