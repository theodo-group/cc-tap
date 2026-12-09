'use client'

import { Bot, Brain, Globe, Plug, Zap, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'

export type SessionFlag = 'compacted' | 'agents' | 'mcp' | 'web' | 'thinking' | 'no-thinking'

export const SESSION_FLAGS: Record<SessionFlag, { icon: LucideIcon; label: string; description: string }> = {
  compacted: { icon: Zap, label: 'Compacted', description: 'The context was compacted at least once' },
  agents: { icon: Bot, label: 'Agents', description: 'Launched sub-agents' },
  mcp: { icon: Plug, label: 'MCP', description: 'Called an MCP tool' },
  web: { icon: Globe, label: 'Web', description: 'Searched or fetched the web' },
  thinking: { icon: Brain, label: 'Thinking', description: 'Used extended thinking' },
  'no-thinking': { icon: Brain, label: 'No thinking', description: 'Never used extended thinking' },
}

export function FlagBadge({ flag, className }: { flag: SessionFlag; className?: string }) {
  const { icon: Icon, label, description } = SESSION_FLAGS[flag]
  return (
    <span
      title={description}
      className={cn(
        'inline-flex h-5 items-center gap-1 whitespace-nowrap rounded border border-border bg-muted/50 px-1.5 text-[12px] font-medium text-foreground',
        flag === 'no-thinking' && 'text-muted-foreground',
        className,
      )}
    >
      <Icon className="size-3 shrink-0 text-muted-foreground" aria-hidden />
      {label}
    </span>
  )
}

interface BadgeProps {
  has_compaction?: boolean
  uses_task_agent?: boolean
  uses_mcp?: boolean
  uses_web_search?: boolean
  uses_web_fetch?: boolean
  has_thinking?: boolean
  thinking?: 'when-used' | 'when-missing'
}

export function SessionBadges({
  has_compaction,
  uses_task_agent,
  uses_mcp,
  uses_web_search,
  uses_web_fetch,
  has_thinking,
  thinking = 'when-used',
}: BadgeProps) {
  const flags: SessionFlag[] = []
  if (has_compaction) flags.push('compacted')
  if (uses_task_agent) flags.push('agents')
  if (uses_mcp) flags.push('mcp')
  if (uses_web_search || uses_web_fetch) flags.push('web')
  if (thinking === 'when-used' && has_thinking) flags.push('thinking')
  if (thinking === 'when-missing' && has_thinking === false) flags.push('no-thinking')
  if (flags.length === 0) return null
  return (
    <div className="flex flex-wrap gap-1">
      {flags.map(f => <FlagBadge key={f} flag={f} />)}
    </div>
  )
}
