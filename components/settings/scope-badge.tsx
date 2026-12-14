import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import type { SettingsScope } from '@/types/claude'

const SCOPE_STYLE: Record<SettingsScope, string> = {
  managed: 'border-tap-bad/40 text-tap-bad',
  local: 'border-tap-warn/40 text-tap-warn',
  project: 'border-tap-series-2/40 text-tap-series-2',
  user: 'border-border text-muted-foreground',
}

export const SCOPE_HINT: Record<SettingsScope, string> = {
  managed: 'Set by your organization; nothing else can override it',
  local: "This project's .claude/settings.local.json, only on your machine",
  project: "This project's .claude/settings.json, shared through git",
  user: '~/.claude/settings.json, for every project',
}

export function ScopeBadge({ scope, className }: { scope: SettingsScope; className?: string }) {
  return (
    <Badge variant="outline" title={SCOPE_HINT[scope]} className={cn('font-mono text-[10px] px-1.5 py-0', SCOPE_STYLE[scope], className)}>
      {scope}
    </Badge>
  )
}
