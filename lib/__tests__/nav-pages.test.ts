import { describe, expect, it } from 'vitest'
import {
  NAV_PAGES, WRAPPED_HREF,
  isMoreShown, isPageShown, parsePageOverrides, splitNav, toggleMore, withPageShown,
} from '@/lib/nav-pages'

const page = (href: string) => NAV_PAGES.find(p => p.href === href)!
const hrefs = (pages: { href: string }[]) => pages.map(p => p.href)

describe('splitNav', () => {
  it('places every page exactly once, whatever is hidden', () => {
    const everythingHidden = Object.fromEntries(NAV_PAGES.map(p => [p.href, false]))
    for (const overrides of [{}, everythingHidden, { '/history': true, '/costs': false }]) {
      const { groups, more } = splitNav(overrides, false)
      const placed = [...groups.flatMap(g => hrefs(g.pages)), ...hrefs(more)].sort()
      expect(placed).toEqual(hrefs(NAV_PAGES).sort())
    }
  })

  it('shows the default pages and puts the rest under More', () => {
    const { groups, more } = splitNav({}, false)
    expect(groups.flatMap(g => hrefs(g.pages))).toEqual([
      '/sessions', '/live', '/projects', '/costs', '/usage', '/workspace', '/team',
    ])
    expect(hrefs(more)).toContain(WRAPPED_HREF)
  })

  it('drops a group that has no shown page', () => {
    const { groups } = splitNav({ '/workspace': false }, false)
    expect(groups.map(g => g.label)).toEqual(['Sessions', 'Stats', 'Share'])
  })

  it('leaves Overview and Settings out, since the logo and the footer hold them', () => {
    expect(hrefs(NAV_PAGES)).not.toContain('/')
    expect(hrefs(NAV_PAGES)).not.toContain('/settings')
  })
})

describe('Wrapped', () => {
  it('is shown by default in season and under More out of season', () => {
    expect(isPageShown(page(WRAPPED_HREF), {}, true)).toBe(true)
    expect(isPageShown(page(WRAPPED_HREF), {}, false)).toBe(false)
  })

  it('follows the user choice in and out of season', () => {
    expect(isPageShown(page(WRAPPED_HREF), { [WRAPPED_HREF]: false }, true)).toBe(false)
    expect(isPageShown(page(WRAPPED_HREF), { [WRAPPED_HREF]: true }, false)).toBe(true)
  })
})

describe('withPageShown', () => {
  it('stores a choice that differs from the default and forgets one that matches it', () => {
    const hidden = withPageShown({}, page('/costs'), false, false)
    expect(hidden).toEqual({ '/costs': false })
    expect(withPageShown(hidden, page('/costs'), true, false)).toEqual({})
  })
})

describe('parsePageOverrides', () => {
  it('keeps boolean choices for known pages only', () => {
    expect(parsePageOverrides('{"/costs":false,"/nope":true,"/live":"yes"}')).toEqual({ '/costs': false })
  })

  it('answers no overrides for missing or malformed storage', () => {
    for (const raw of [null, '', 'not json', '[]', 'null', '3']) {
      expect(parsePageOverrides(raw)).toEqual({})
    }
  })
})

describe('More', () => {
  const more = [page('/history'), page('/plans')]
  const untouched = { opened: false, closedAt: null }

  it('is closed until the current page is inside it', () => {
    expect(isMoreShown(untouched, '/sessions', more)).toBe(false)
    expect(isMoreShown(untouched, '/history', more)).toBe(true)
  })

  it('can be closed while the current page is inside it', () => {
    const closed = toggleMore(untouched, '/history', more)
    expect(isMoreShown(closed, '/history', more)).toBe(false)
  })

  it('opens again on the next page inside it after being closed', () => {
    const closed = toggleMore(untouched, '/history', more)
    expect(isMoreShown(closed, '/plans', more)).toBe(true)
  })

  it('stays open across pages once opened by hand', () => {
    const opened = toggleMore(untouched, '/sessions', more)
    expect(isMoreShown(opened, '/sessions', more)).toBe(true)
    expect(isMoreShown(opened, '/costs', more)).toBe(true)
    expect(isMoreShown(toggleMore(opened, '/costs', more), '/costs', more)).toBe(false)
  })
})
