'use client'

import { createContext, useContext, useState, useSyncExternalStore } from 'react'

interface SidebarContextType {
  collapsed: boolean
  toggle: () => void
  mobileOpen: boolean
  setMobileOpen: (v: boolean) => void
}

const SidebarContext = createContext<SidebarContextType>({
  collapsed: false,
  toggle: () => {},
  mobileOpen: false,
  setMobileOpen: () => {},
})

const STORAGE_KEY = 'cc-sidebar-collapsed'

const collapsedListeners = new Set<() => void>()

function currentCollapsed(): boolean {
  return document.documentElement.dataset.sidebar === 'collapsed'
}

function serverCollapsed(): boolean {
  return false
}

function subscribeToCollapsed(listener: () => void) {
  collapsedListeners.add(listener)
  return () => { collapsedListeners.delete(listener) }
}

function chooseCollapsed(next: boolean) {
  if (next) document.documentElement.dataset.sidebar = 'collapsed'
  else delete document.documentElement.dataset.sidebar
  try { localStorage.setItem(STORAGE_KEY, String(next)) } catch {}
  collapsedListeners.forEach(listener => listener())
}

export function SidebarProvider({ children }: { children: React.ReactNode }) {
  const collapsed = useSyncExternalStore(subscribeToCollapsed, currentCollapsed, serverCollapsed)
  const [mobileOpen, setMobileOpen] = useState(false)

  function toggle() {
    chooseCollapsed(!collapsed)
  }

  return (
    <SidebarContext.Provider value={{ collapsed, toggle, mobileOpen, setMobileOpen }}>
      {children}
    </SidebarContext.Provider>
  )
}

export function useSidebar() {
  return useContext(SidebarContext)
}
