'use client'

import { useRouter } from 'next/navigation'
import { useState, type ReactNode } from 'react'
import { useSWRConfig } from 'swr'
import { Search, RefreshCw, Menu } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useSidebar } from '@/components/layout/sidebar-context'
import { LiveCaptureButton } from '@/components/proxy/live-capture-button'
import { useToast } from '@/components/ui/toast'
import { UsagePill } from '@/components/usage/usage-pill'
import { disconnectSignal } from '@/lib/base-path'
import { refreshData } from '@/lib/refresh'
import { cn } from '@/lib/utils'

interface TopBarProps {
  title: string
  subtitle?: string
  actions?: ReactNode
  className?: string
}

export function TopBar({ title, subtitle, actions, className }: TopBarProps) {
  const router = useRouter()
  const { cache, mutate } = useSWRConfig()
  const { setMobileOpen } = useSidebar()
  const { toast } = useToast()
  const [refreshing, setRefreshing] = useState(false)
  const [refreshedAt, setRefreshedAt] = useState<Date | null>(null)
  const refreshHint = refreshedAt
    ? `Refresh data · last refreshed at ${refreshedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
    : 'Refresh data'

  async function handleRefresh() {
    setRefreshing(true)
    try {
      await refreshData(cache, mutate)
      if (disconnectSignal.aborted) return
      router.refresh()
      setRefreshedAt(new Date())
      toast({ title: 'Data refreshed', description: 'Latest analytics loaded from ~/.claude/' })
    } catch (err) {
      if (disconnectSignal.aborted) return
      toast({
        variant: 'error',
        title: 'Refresh failed',
        description: err instanceof Error ? err.message : 'Could not reload analytics.',
      })
    } finally {
      setTimeout(() => setRefreshing(false), 800)
    }
  }

  return (
    <>
      <div className="flex h-9 shrink-0 items-center justify-between gap-4 border-b border-border bg-muted px-4 md:px-6 dark:bg-card">
        <UsagePill />
        <button
          type="button"
          onClick={() => window.dispatchEvent(new CustomEvent('open-search'))}
          className="-mx-2 ml-auto flex h-7 items-center gap-2 rounded-md px-2 text-xs text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
        >
          <Search className="size-3.5" aria-hidden />
          <span className="hidden sm:inline">Search</span>
          <kbd className="font-sans text-[11px] tracking-wide">⌘K</kbd>
        </button>
      </div>
      <header
        className={cn(
          'sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-border bg-sidebar/95 backdrop-blur px-4 md:px-6',
          className
        )}
      >
        <div className="min-w-0">
          <h1 className="text-[22px] leading-7 font-semibold tracking-tight text-foreground truncate">{title}</h1>
          {subtitle && <p className="text-xs text-muted-foreground truncate">{subtitle}</p>}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {actions && <div className="hidden items-center gap-2 md:flex">{actions}</div>}
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setMobileOpen(true)}
            className="md:hidden"
            aria-label="Open menu"
          >
            <Menu className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={handleRefresh}
            disabled={refreshing}
            aria-label={refreshing ? 'Refreshing data' : refreshHint}
            title={refreshHint}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
          </Button>
          <LiveCaptureButton />
        </div>
      </header>
      {actions && <div className="flex items-center gap-2 px-4 pt-4 md:hidden">{actions}</div>}
    </>
  )
}
