'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { mutate } from 'swr'
import { Search, RefreshCw, Menu } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useSidebar } from '@/components/layout/sidebar-context'
import { LiveCaptureButton } from '@/components/proxy/live-capture-button'
import { useToast } from '@/components/ui/toast'
import { UsagePill } from '@/components/usage/usage-pill'
import { cn } from '@/lib/utils'

interface TopBarProps {
  title: string
  subtitle?: string
  className?: string
}

export function TopBar({ title, subtitle, className }: TopBarProps) {
  const router = useRouter()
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
      await mutate(() => true, undefined, { revalidate: true })
      router.refresh()
      setRefreshedAt(new Date())
      toast({ title: 'Data refreshed', description: 'Latest analytics loaded from ~/.claude/' })
    } catch (err) {
      toast({
        title: 'Refresh failed',
        description: err instanceof Error ? err.message : 'Could not reload analytics.',
      })
    } finally {
      setTimeout(() => setRefreshing(false), 800)
    }
  }

  return (
    <header
      className={cn(
        'sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-border bg-background/95 backdrop-blur px-4 md:px-6',
        className
      )}
    >
      <div className="min-w-0">
        <h1 className="text-[22px] leading-7 font-semibold tracking-tight text-foreground truncate">{title}</h1>
        {subtitle && <p className="text-xs text-muted-foreground truncate">{subtitle}</p>}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <div className="contents [&>span:only-child]:hidden">
          <UsagePill />
          <span aria-hidden className="mx-1 hidden h-5 w-px bg-border md:block" />
        </div>

        <Button
          variant="ghost"
          size="icon"
          onClick={() => setMobileOpen(true)}
          className="md:hidden"
          aria-label="Open menu"
        >
          <Menu className="w-4 h-4" />
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => window.dispatchEvent(new CustomEvent('open-search'))}
          className="hidden items-center xl:w-52 justify-start gap-2 border-transparent bg-muted font-normal text-muted-foreground shadow-none hover:bg-accent md:flex dark:border-transparent dark:bg-muted dark:hover:bg-accent"
        >
          <Search className="w-3.5 h-3.5" />
          Search
          <kbd className="ml-auto text-[10px] text-muted-foreground border border-border rounded-sm px-1 font-sans">⌘K</kbd>
        </Button>

        <Button
          variant="outline"
          size="icon"
          onClick={() => window.dispatchEvent(new CustomEvent('open-search'))}
          className="md:hidden"
          aria-label="Search"
        >
          <Search className="w-4 h-4" />
        </Button>

        <Button
          variant="ghost"
          size="icon"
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
  )
}
