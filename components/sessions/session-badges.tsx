'use client'

import { Bot, Brain, Globe, Plug, Zap, type LucideIcon } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

export type SessionFlag = 'compacted' | 'agents' | 'mcp' | 'web' | 'thinking' | 'no-thinking'

interface FlagStyle {
  icon: LucideIcon
  label: string
  description: string
  ink: string
  tint: string
}

const NEUTRAL = { ink: 'text-muted-foreground', tint: 'border-border bg-muted/50' }

export const SESSION_FLAGS: Record<SessionFlag, FlagStyle> = {
  compacted: { icon: Zap, label: 'Compacted', description: 'The context was compacted at least once', ink: 'text-tap-warn', tint: 'border-tap-warn/30 bg-tap-warn/10' },
  agents: { icon: Bot, label: 'Agents', description: 'Launched sub-agents', ink: 'text-tap-series-4', tint: 'border-tap-series-4/30 bg-tap-series-4/10' },
  mcp: { icon: Plug, label: 'MCP', description: 'Called an MCP tool', ink: 'text-tap-series-2', tint: 'border-tap-series-2/30 bg-tap-series-2/10' },
  web: { icon: Globe, label: 'Web', description: 'Searched or fetched the web', ink: 'text-tap-series-5', tint: 'border-tap-series-5/30 bg-tap-series-5/10' },
  thinking: { icon: Brain, label: 'Thinking', description: 'Used extended thinking', ...NEUTRAL },
  'no-thinking': { icon: Brain, label: 'No thinking', description: 'Never used extended thinking', ...NEUTRAL },
}

export function FlagBadge({ flag, className }: { flag: SessionFlag; className?: string }) {
  const { icon: Icon, label, description, ink } = SESSION_FLAGS[flag]
  return (
    <span
      title={description}
      className={cn(
        'inline-flex h-5 items-center gap-1 whitespace-nowrap rounded-sm border border-border bg-muted/50 px-1.5 text-[12px] font-medium text-foreground',
        flag === 'no-thinking' && 'text-muted-foreground',
        className,
      )}
    >
      <Icon className={cn('size-3 shrink-0', ink)} aria-hidden />
      {label}
    </span>
  )
}

function FlagIcon({ flag }: { flag: SessionFlag }) {
  const { icon: Icon, label, description, ink } = SESSION_FLAGS[flag]
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          role="img"
          aria-label={label}
          className="inline-flex size-4 shrink-0 items-center justify-center rounded-sm transition-colors hover:bg-foreground/10"
        >
          <Icon className={cn('size-3.5', ink)} aria-hidden />
        </span>
      </TooltipTrigger>
      <TooltipContent side="left" className="text-xs">
        <span className="font-semibold">{label}</span> · {description}
      </TooltipContent>
    </Tooltip>
  )
}

interface SessionFlagSource {
  has_compaction?: boolean
  uses_task_agent?: boolean
  uses_mcp?: boolean
  uses_web_search?: boolean
  uses_web_fetch?: boolean
  has_thinking?: boolean
  thinking?: 'when-used' | 'when-missing'
}

function flagsOf({ has_compaction, uses_task_agent, uses_mcp, uses_web_search, uses_web_fetch, has_thinking, thinking = 'when-used' }: SessionFlagSource): SessionFlag[] {
  const flags: SessionFlag[] = []
  if (has_compaction) flags.push('compacted')
  if (uses_task_agent) flags.push('agents')
  if (uses_mcp) flags.push('mcp')
  if (uses_web_search || uses_web_fetch) flags.push('web')
  if (thinking === 'when-used' && has_thinking) flags.push('thinking')
  if (thinking === 'when-missing' && has_thinking === false) flags.push('no-thinking')
  return flags
}

export function SessionBadges(source: SessionFlagSource) {
  const flags = flagsOf(source)
  if (flags.length === 0) return null
  return (
    <div className="flex flex-wrap gap-1">
      {flags.map(f => <FlagBadge key={f} flag={f} />)}
    </div>
  )
}

export function SessionFlagIcons(source: SessionFlagSource) {
  const flags = flagsOf(source)
  if (flags.length === 0) return null
  const slots: SessionFlag[] = ['compacted', 'agents', 'mcp', 'web', source.thinking === 'when-missing' ? 'no-thinking' : 'thinking']
  return (
    <TooltipProvider delayDuration={100}>
      <div className="flex gap-0.5 pt-0.5">
        {slots.map(f => (flags.includes(f) ? <FlagIcon key={f} flag={f} /> : <span key={f} aria-hidden className="size-4 shrink-0" />))}
      </div>
    </TooltipProvider>
  )
}
