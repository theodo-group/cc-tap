'use client'

import { useEffect, useSyncExternalStore, type ReactNode } from 'react'
import { SWRConfig, useSWRConfig } from 'swr'
import { RotateCw, Unplug } from 'lucide-react'
import { useProxyStatus } from '@/components/proxy/status'
import { Button } from '@/components/ui/button'
import { disconnectSignal } from '@/lib/base-path'

const STATUS_INTERVAL_MS = 3_000

function subscribe(onDisconnect: () => void) {
  disconnectSignal.addEventListener('abort', onDisconnect)
  return () => disconnectSignal.removeEventListener('abort', onDisconnect)
}

function isDisconnected() {
  return disconnectSignal.aborted
}

function StatusPoller() {
  const { isVisible, isOnline, isPaused } = useSWRConfig()
  const { error, isValidating, mutate } = useProxyStatus(STATUS_INTERVAL_MS)
  useEffect(() => {
    if (!error || isValidating) return
    const retry = setTimeout(() => {
      if (isVisible() && isOnline() && !isPaused()) void mutate()
    }, STATUS_INTERVAL_MS)
    return () => clearTimeout(retry)
  }, [error, isValidating, isVisible, isOnline, isPaused, mutate])
  return null
}

export function ServerConnection({ children }: { children: ReactNode }) {
  const disconnected = useSyncExternalStore(subscribe, isDisconnected, () => false)
  if (disconnected) {
    return (
      <main className="grid min-h-dvh place-items-center bg-background px-6 text-center">
        <div role="status" className="flex max-w-sm flex-col items-center">
          <div className="mb-5 rounded-xl border bg-card p-3 text-muted-foreground">
            <Unplug aria-hidden className="size-6" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">cc-tap disconnected</h1>
          <p className="mt-2 text-balance text-sm leading-6 text-muted-foreground">
            The server has stopped. Reload this page when it&apos;s running again.
          </p>
          <Button className="mt-6" onClick={() => window.location.reload()}>
            <RotateCw aria-hidden />
            Reload page
          </Button>
        </div>
      </main>
    )
  }
  return (
    <SWRConfig value={{ isPaused: isDisconnected }}>
      <StatusPoller />
      {children}
    </SWRConfig>
  )
}
