'use client'

import { createContext, useContext, useState, useSyncExternalStore } from 'react'

interface SidebarContextType {
  collapsed: boolean
  toggle: () => void
  mobileOpen: boolean
  setMobileOpen: (v: boolean) => void
  ready: boolean
}

const SidebarContext = createContext<SidebarContextType>({
  collapsed: false,
  toggle: () => {},
  mobileOpen: false,
  setMobileOpen: () => {},
  ready: false,
})

const STORAGE_KEY = 'cc-sidebar-collapsed'

const collapsedListeners = new Set<() => void>()
let chosenCollapsed: boolean | null = null

function storedCollapsed(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

function currentCollapsed(): boolean {
  chosenCollapsed ??= storedCollapsed()
  return chosenCollapsed
}

function serverCollapsed(): boolean {
  return false
}

function subscribeToCollapsed(listener: () => void) {
  collapsedListeners.add(listener)
  return () => { collapsedListeners.delete(listener) }
}

function chooseCollapsed(next: boolean) {
  chosenCollapsed = next
  try { localStorage.setItem(STORAGE_KEY, String(next)) } catch {}
  collapsedListeners.forEach(listener => listener())
}

const subscribeToNothing = () => () => {}

export function SidebarProvider({ children }: { children: React.ReactNode }) {
  const collapsed = useSyncExternalStore(subscribeToCollapsed, currentCollapsed, serverCollapsed)
  const ready = useSyncExternalStore(subscribeToNothing, () => true, () => false)
  const [mobileOpen, setMobileOpen] = useState(false)

  function toggle() {
    chooseCollapsed(!collapsed)
  }

  return (
    <SidebarContext.Provider value={{ collapsed, toggle, mobileOpen, setMobileOpen, ready }}>
      {children}
    </SidebarContext.Provider>
  )
}

export function useSidebar() {
  return useContext(SidebarContext)
}
