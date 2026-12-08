'use client'

import { useEffect, useId, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  ChevronDown, Ellipsis, Moon, PanelLeft, PanelLeftClose, Pin, PinOff, Settings, Sun,
} from 'lucide-react'
import { PAGE_ICONS } from '@/components/layout/nav'
import { useTheme } from '@/components/theme-provider'
import { useSidebar } from '@/components/layout/sidebar-context'
import { SidebarLogo } from '@/components/layout/sidebar-logo'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { useWrappedUnseen } from '@/components/wrapped/promo'
import { useSidebarPages } from '@/components/layout/use-sidebar-pages'
import {
  OVERVIEW_PAGE, WRAPPED_HREF, isMoreShown, splitNav, toggleMore, type MoreToggleState, type NavPage,
} from '@/lib/nav-pages'

const SLIDE = 'in-data-[animated=true]:transition-transform in-data-[animated=true]:duration-200 in-data-[animated=true]:ease-out motion-reduce:transition-none'
const FADE = 'in-data-[animated=true]:transition-opacity in-data-[animated=true]:duration-150 in-data-[animated=true]:ease-out motion-reduce:transition-none'
const SHIFT_TO_RAIL = '-translate-x-42'
const CANCEL_RAIL_SHIFT = 'translate-x-42'
const RAIL_ITEM_WIDTH = 'w-8'

function NavItem({
  href, label, icon: Icon, active, collapsed, fresh = false,
}: {
  href: string; label: string; icon: React.ElementType; active: boolean; collapsed: boolean
  fresh?: boolean
}) {
  const [tooltipOpen, setTooltipOpen] = useState(false)
  if (!collapsed && tooltipOpen) setTooltipOpen(false)

  return (
    <Tooltip open={collapsed && tooltipOpen} onOpenChange={next => setTooltipOpen(collapsed && next)}>
      <TooltipTrigger asChild>
        <Link
          href={href}
          aria-current={active ? 'page' : undefined}
          className={cn(
            'group/nav relative flex items-center gap-2.5 rounded-md p-2 text-sm transition-colors',
            collapsed && RAIL_ITEM_WIDTH,
            active
              ? 'bg-sidebar-accent font-medium text-sidebar-accent-foreground'
              : 'font-normal text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-accent-foreground',
          )}
        >
          {active && (
            <span
              aria-hidden
              className={cn(
                'absolute left-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-r-full bg-primary',
                FADE,
                collapsed && 'opacity-0',
              )}
            />
          )}
          <Icon
            className={cn(
              'size-4 shrink-0 transition-colors',
              active
                ? collapsed
                  ? 'text-primary'
                  : 'text-sidebar-accent-foreground'
                : 'text-sidebar-foreground/45 group-hover/nav:text-sidebar-foreground/80',
            )}
          />
          <span className={cn('whitespace-nowrap', FADE, collapsed && 'opacity-0')}>{label}</span>
          {fresh && (
            <>
              <span
                aria-hidden
                className={cn('absolute left-[22px] top-1 size-2 rounded-full bg-[#fbbf24]', FADE, !collapsed && 'opacity-0')}
              />
              <span
                className={cn(
                  'ml-auto mr-6 rounded-full bg-[#fbbf24] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[#1c1917]',
                  FADE,
                  collapsed && 'opacity-0',
                )}
              >
                NEW
              </span>
            </>
          )}
        </Link>
      </TooltipTrigger>
      {collapsed && <TooltipContent side="right" className="text-xs">{label}</TooltipContent>}
    </Tooltip>
  )
}

function PinButton({ label, pinned, onClick }: { label: string; pinned: boolean; onClick: () => void }) {
  const action = pinned ? `Move ${label} to More` : `Pin ${label} to the sidebar`
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={action}
      title={action}
      className={cn(
        'absolute right-1.5 top-1/2 flex size-6 -translate-y-1/2 cursor-pointer items-center justify-center rounded',
        'text-sidebar-foreground/45 opacity-0 transition-opacity hover:bg-sidebar-accent hover:text-sidebar-foreground',
        'focus-visible:opacity-100 group-hover/row:opacity-100 [@media(hover:none)]:opacity-60',
      )}
    >
      {pinned ? <PinOff className="size-3.5" /> : <Pin className="size-3.5" />}
    </button>
  )
}

function MoreToggle({
  count, open, collapsed, controls, holdsCurrentPage, onToggle,
}: {
  count: number; open: boolean; collapsed: boolean; controls: string; holdsCurrentPage: boolean
  onToggle: () => void
}) {
  const button = (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-controls={controls}
      aria-label={collapsed ? `More pages (${count})` : undefined}
      className={cn(
        'flex cursor-pointer items-center rounded-md transition-colors hover:text-sidebar-foreground/80',
        holdsCurrentPage && !open ? 'text-primary' : 'text-sidebar-foreground/40',
        collapsed
          ? cn(RAIL_ITEM_WIDTH, 'justify-center p-2')
          : 'w-full gap-1.5 px-2 pb-1 text-[11px] font-medium uppercase tracking-wider',
      )}
    >
      {collapsed ? <Ellipsis className="size-4" /> : (
        <>
          More
          <span className="tabular-nums">{count}</span>
          <ChevronDown className={cn('ml-auto size-3.5 transition-transform', open && 'rotate-180')} />
        </>
      )}
    </button>
  )

  if (!collapsed) return button
  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent side="right" className="text-xs">More pages</TooltipContent>
    </Tooltip>
  )
}

function SidebarContents({
  collapsed = false,
  onNavigate,
}: {
  collapsed?: boolean
  onNavigate?: () => void
}) {
  const pathname = usePathname()
  const { theme, toggle: toggleTheme, mounted } = useTheme()
  const { toggle: toggleCollapsed } = useSidebar()
  const wrappedUnseen = useWrappedUnseen()
  const { overrides, wrappedInSeason, setShown, reset } = useSidebarPages()
  const customized = Object.keys(overrides).length > 0
  const { groups, more } = splitNav(overrides, wrappedInSeason)
  const [moreState, setMoreState] = useState<MoreToggleState>({ opened: false, closedAt: null })
  const moreId = useId()
  const moreShown = isMoreShown(moreState, pathname, more)
  const groupGap = collapsed ? cn(RAIL_ITEM_WIDTH, 'mt-2 border-t border-sidebar-border pt-2') : 'mt-4'

  const renderPage = (page: NavPage, pinned: boolean) => (
    <div key={page.href} className="group/row relative">
      <div onClick={onNavigate}>
        <NavItem
          href={page.href}
          label={page.label}
          icon={PAGE_ICONS[page.href]}
          active={pathname === page.href}
          collapsed={collapsed}
          fresh={page.href === WRAPPED_HREF && wrappedUnseen}
        />
      </div>
      {!collapsed && (
        <PinButton label={page.label} pinned={pinned} onClick={() => setShown(page, !pinned)} />
      )}
    </div>
  )

  return (
    <div className="flex flex-col h-full">
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-sidebar-border pl-4 pr-3.5">
        <div inert={collapsed} className={cn(FADE, collapsed && 'opacity-0')}>
          <Link
            href="/"
            aria-label="Overview"
            aria-current={pathname === '/' ? 'page' : undefined}
            onClick={onNavigate}
            className="rounded-md"
          >
            <SidebarLogo />
          </Link>
        </div>
        <span className={cn('hidden md:block', SLIDE, collapsed && SHIFT_TO_RAIL)}>
          <button
            onClick={toggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="flex p-1.5 rounded-md text-sidebar-foreground/50 hover:text-sidebar-foreground hover:bg-sidebar-accent transition-colors cursor-pointer"
          >
            {collapsed
              ? <PanelLeft className="w-4 h-4" />
              : <PanelLeftClose className="w-4 h-4" />}
          </button>
        </span>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-3">
        <TooltipProvider delayDuration={100}>
          {collapsed && (
            <div className={cn(RAIL_ITEM_WIDTH, 'mb-2 border-b border-sidebar-border pb-2')}>
              <NavItem {...OVERVIEW_PAGE} icon={PAGE_ICONS[OVERVIEW_PAGE.href]} active={pathname === OVERVIEW_PAGE.href} collapsed />
            </div>
          )}
          {groups.map((group, i) => (
            <div
              key={group.label}
              role="group"
              aria-label={group.label}
              className={cn('space-y-0.5', i > 0 && groupGap)}
            >
              {!collapsed && (
                <div
                  aria-hidden
                  className="px-2 pb-1 text-[11px] font-medium uppercase tracking-wider text-sidebar-foreground/40"
                >
                  {group.label}
                </div>
              )}
              {group.pages.map(page => renderPage(page, true))}
            </div>
          ))}
          {more.length > 0 && (
            <div className={cn('space-y-0.5', groups.length > 0 && groupGap)}>
              <MoreToggle
                count={more.length}
                open={moreShown}
                collapsed={collapsed}
                controls={moreId}
                holdsCurrentPage={more.some(page => page.href === pathname)}
                onToggle={() => setMoreState(toggleMore(moreState, pathname, more))}
              />
              {moreShown && (
                <div id={moreId} role="group" aria-label="More pages" className="space-y-0.5">
                  {more.map(page => renderPage(page, false))}
                  {!collapsed && !customized && (
                    <p className="px-2 py-1.5 text-xs text-sidebar-foreground/35">
                      Pin a page to keep it above.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
          {!collapsed && customized && (moreShown || more.length === 0) && (
            <button
              type="button"
              onClick={reset}
              className="mt-1 block cursor-pointer px-2 py-1.5 text-xs text-sidebar-foreground/45 transition-colors hover:text-sidebar-foreground"
            >
              Reset sidebar
            </button>
          )}
        </TooltipProvider>
      </nav>

      <div className="flex items-center justify-between border-t border-sidebar-border py-3 pl-4 pr-3.5">
        <span inert={collapsed} className={cn(FADE, collapsed && 'opacity-0')}>
          <a
            href={`https://github.com/theodo-group/cc-tap/releases/tag/v${process.env.CC_TAP_VERSION}`}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`cc-tap version ${process.env.CC_TAP_VERSION}, release notes`}
            className="font-mono text-xs tabular-nums text-sidebar-foreground/50 hover:text-sidebar-foreground transition-colors"
          >
            v{process.env.CC_TAP_VERSION}
          </a>
        </span>
        <div className={cn('flex items-center gap-1', SLIDE, collapsed && cn('flex-col', SHIFT_TO_RAIL))}>
          <Link
            href="/settings"
            aria-label="Settings"
            title="Settings"
            aria-current={pathname === '/settings' ? 'page' : undefined}
            onClick={onNavigate}
            className={cn(
              'flex size-7 items-center justify-center rounded-md transition-colors hover:bg-sidebar-accent',
              pathname === '/settings' ? 'text-primary' : 'text-sidebar-foreground/50 hover:text-sidebar-foreground',
            )}
          >
            <Settings className="size-4" />
          </Link>
          <button
            onClick={e => toggleTheme({ x: e.clientX, y: e.clientY })}
            aria-label="Toggle theme"
            className="flex size-7 items-center justify-center rounded-md text-sidebar-foreground/50 hover:text-sidebar-foreground hover:bg-sidebar-accent transition-colors cursor-pointer"
          >
            {!mounted ? (
              <span className="block w-4 h-4" aria-hidden />
            ) : (
              <span className="t-icon-swap" data-state={theme === 'dark' ? 'a' : 'b'}>
                <Sun className="t-icon w-4 h-4" data-icon="a" />
                <Moon className="t-icon w-4 h-4" data-icon="b" />
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  )
}

export function Sidebar() {
  const { collapsed, mobileOpen, setMobileOpen, ready } = useSidebar()
  const [animated, setAnimated] = useState(false)

  useEffect(() => {
    if (!ready) return
    let inner = 0
    const outer = requestAnimationFrame(() => {
      inner = requestAnimationFrame(() => setAnimated(true))
    })
    return () => {
      cancelAnimationFrame(outer)
      cancelAnimationFrame(inner)
    }
  }, [ready])

  return (
    <>
      <div data-animated={animated}>
        <aside
          className={cn(
            'hidden md:block fixed left-0 top-0 h-screen w-56 overflow-hidden border-r border-sidebar-border bg-sidebar z-40',
            SLIDE,
            collapsed && SHIFT_TO_RAIL,
          )}
        >
          <div className={cn('h-full', SLIDE, collapsed && CANCEL_RAIL_SHIFT)}>
            <SidebarContents collapsed={collapsed} />
          </div>
        </aside>
      </div>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-56 p-0 bg-sidebar border-sidebar-border">
          <SidebarContents onNavigate={() => setMobileOpen(false)} />
        </SheetContent>
      </Sheet>
    </>
  )
}
