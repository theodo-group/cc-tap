'use client'

import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react'
import { Bell, BellOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { computeActiveAlerts, type AlertDef } from '@/lib/usage-alerts'
import type { UsageResponse } from '@/app/usage/page'

const ENABLED_KEY = 'cclens_usage_alerts_enabled'
const FIRED_KEY = 'cclens_usage_alerts_fired'

function firedHas(id: string): boolean {
  try { return (JSON.parse(localStorage.getItem(FIRED_KEY) || '[]') as string[]).includes(id) }
  catch { return false }
}
function firedAdd(id: string) {
  try {
    const arr = JSON.parse(localStorage.getItem(FIRED_KEY) || '[]') as string[]
    if (!arr.includes(id)) arr.push(id)
    localStorage.setItem(FIRED_KEY, JSON.stringify(arr.slice(-100)))
  } catch {}
}

type Permission = NotificationPermission | 'unsupported'

const settingListeners = new Set<() => void>()

function subscribeToSettings(listener: () => void) {
  settingListeners.add(listener)
  return () => { settingListeners.delete(listener) }
}

function notifySettings() {
  settingListeners.forEach(listener => listener())
}

function storedEnabled(): boolean {
  return localStorage.getItem(ENABLED_KEY) === '1'
}

function storeEnabled(enabled: boolean) {
  localStorage.setItem(ENABLED_KEY, enabled ? '1' : '0')
  notifySettings()
}

function currentPermission(): Permission {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
}

async function requestPermission(): Promise<Permission> {
  if (typeof Notification === 'undefined') return 'unsupported'
  if (Notification.permission !== 'default') return Notification.permission
  const permission = await Notification.requestPermission()
  notifySettings()
  return permission
}

export function UsageAlerts({ data }: { data: UsageResponse }) {
  const enabled = useSyncExternalStore(subscribeToSettings, storedEnabled, () => false)
  const permission = useSyncExternalStore(subscribeToSettings, currentPermission, () => 'default')
  const prev5h = useRef<number | null>(null)
  const prev7d = useRef<number | null>(null)

  const fire = useCallback((def: AlertDef) => {
    if (permission !== 'granted' || firedHas(def.id)) return
    try {
      new Notification(def.title, { body: def.body, tag: def.id })
      firedAdd(def.id)
    } catch {}
  }, [permission])

  useEffect(() => {
    if (!enabled || permission !== 'granted') {
      prev5h.current = data.fiveHour.startMs !== null ? data.fiveHour.resetMs : prev5h.current
      prev7d.current = data.weekly.startMs !== null ? data.weekly.resetMs : prev7d.current
      return
    }
    const now = data.now

    const b = data.fiveHour
    if (b.startMs !== null && b.resetMs !== null) {
      prev5h.current = b.resetMs
    } else if (prev5h.current !== null && now >= prev5h.current) {
      fire({ id: `reset5h-${prev5h.current}`, title: '5-hour window reset', body: 'Your Claude Code session limit is clear again.' })
      prev5h.current = null
    }

    const w = data.weekly
    if (w.resetMs !== null) {
      if (w.startMs !== null && now < w.resetMs) {
        prev7d.current = w.resetMs
      } else if (prev7d.current !== null && now >= prev7d.current) {
        fire({ id: `reset7d-${prev7d.current}`, title: 'Weekly window reset', body: 'Your 7-day limit is clear again.' })
        prev7d.current = null
      }
    }

    for (const def of computeActiveAlerts(data, now)) fire(def)
  }, [data, enabled, permission, fire])

  async function toggle() {
    if (enabled) {
      storeEnabled(false)
      return
    }
    if (await requestPermission() === 'granted') storeEnabled(true)
  }

  const active = enabled && permission === 'granted'

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="space-y-1">
        <div className="flex items-center gap-2 font-medium">
          {active ? <Bell className="w-4 h-4 text-[#d97706]" /> : <BellOff className="w-4 h-4 text-muted-foreground" />}
          Reset pings &amp; cap warnings
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed max-w-xl">
          Browser notifications when a window resets, when you cross 80% / 95% of an estimated cap, and when you&apos;re on pace to hit the cap soon. Fires while this tab is open.
          {permission === 'denied' && <span className="text-destructive"> Notifications are blocked in your browser settings.</span>}
          {permission === 'unsupported' && <span className="text-destructive"> This browser doesn&apos;t support notifications.</span>}
        </p>
      </div>
      <Button
        onClick={toggle}
        variant={active ? 'outline' : 'default'}
        size="sm"
        disabled={permission === 'denied' || permission === 'unsupported'}
        className="gap-2 shrink-0"
      >
        {active ? <BellOff className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
        {active ? 'Disable' : 'Enable'} alerts
      </Button>
    </div>
  )
}
