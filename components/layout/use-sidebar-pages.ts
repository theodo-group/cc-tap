'use client'

import { useMemo, useSyncExternalStore } from 'react'
import { parsePageOverrides, withPageShown, type NavPage } from '@/lib/nav-pages'
import { readSidebarPages, subscribeSidebarPages, writeSidebarPages } from '@/lib/sidebar-storage'
import { useWrappedSeason } from '@/components/wrapped/promo'

export function useSidebarPages() {
  const raw = useSyncExternalStore(subscribeSidebarPages, readSidebarPages, () => null)
  const overrides = useMemo(() => parsePageOverrides(raw), [raw])
  const wrappedInSeason = useWrappedSeason() !== null

  return {
    overrides,
    wrappedInSeason,
    setShown: (page: NavPage, shown: boolean) =>
      writeSidebarPages(withPageShown(overrides, page, shown, wrappedInSeason)),
    reset: () => writeSidebarPages({}),
  }
}
