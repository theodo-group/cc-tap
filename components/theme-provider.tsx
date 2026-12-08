'use client'

import { createContext, useContext, useEffect, useSyncExternalStore } from 'react'

type Theme = 'dark' | 'light'

type ToggleOrigin = { x: number; y: number }

type ViewTransitionDocument = Document & {
  startViewTransition?: (cb: () => void) => { ready: Promise<void> }
}

const ThemeContext = createContext<{
  theme: Theme
  toggle: (origin?: ToggleOrigin) => void
  mounted: boolean
}>({
  theme: 'dark',
  toggle: () => {},
  mounted: false,
})

export function useTheme() {
  return useContext(ThemeContext)
}

const themeListeners = new Set<() => void>()
let chosenTheme: Theme | null = null

function storedTheme(): Theme {
  try {
    return localStorage.getItem('theme') === 'light' ? 'light' : 'dark'
  } catch {
    return 'dark'
  }
}

function currentTheme(): Theme {
  chosenTheme ??= storedTheme()
  return chosenTheme
}

function serverTheme(): Theme {
  return 'dark'
}

function subscribeToTheme(listener: () => void) {
  themeListeners.add(listener)
  return () => { themeListeners.delete(listener) }
}

function chooseTheme(next: Theme) {
  chosenTheme = next
  themeListeners.forEach(listener => listener())
}

const subscribeToNothing = () => () => {}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useSyncExternalStore(subscribeToTheme, currentTheme, serverTheme)
  const mounted = useSyncExternalStore(subscribeToNothing, () => true, () => false)

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])

  function toggle(origin?: ToggleOrigin) {
    const next: Theme = theme === 'dark' ? 'light' : 'dark'
    try {
      localStorage.setItem('theme', next)
    } catch {}

    const applyClass = () => {
      document.documentElement.classList.toggle('dark', next === 'dark')
    }

    const doc = document as ViewTransitionDocument
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

    if (!doc.startViewTransition || prefersReduced) {
      if (!prefersReduced) {
        const root = document.documentElement
        root.classList.add('theme-transition')
        window.setTimeout(() => root.classList.remove('theme-transition'), 320)
      }
      applyClass()
      chooseTheme(next)
      return
    }

    const x = origin?.x ?? window.innerWidth - 48
    const y = origin?.y ?? window.innerHeight - 48
    const endRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    )

    const transition = doc.startViewTransition(applyClass)
    transition.ready.then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${endRadius}px at ${x}px ${y}px)`,
          ],
        },
        {
          duration: 480,
          easing: getComputedStyle(document.documentElement).getPropertyValue('--ease-out').trim() || 'ease-out',
          pseudoElement: '::view-transition-new(root)',
        }
      )
    })

    chooseTheme(next)
  }

  return (
    <ThemeContext.Provider value={{ theme, toggle, mounted }}>
      {children}
    </ThemeContext.Provider>
  )
}
