'use client'

import { useSearchDisclosure } from './use-search-disclosure'
import { categoryColorMix, isMcpTool, toolBarColor, toolDisplayName } from '@/lib/tool-categories'
import { toolCallArg, toolInputJson } from '@/lib/tool-display'
import { callPart, inputPart } from '@/lib/replay-search'
import type { ToolCall } from '@/types/claude'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import {
  Wrench,
  Search,
  Globe,
  ClipboardList,
  CheckCircle2,
  ListTodo,
  Plug,
  Bot,
  ChevronDown,
  type LucideIcon,
} from 'lucide-react'

function ExpandableBlock({ label, text, autoOpen = false, searchPart }: { label: string; text: string; autoOpen?: boolean; searchPart?: string }) {
  const { open: isOpen, toggle } = useSearchDisclosure(autoOpen)
  const long = text.length > 1000
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground/70">
          {label}
        </p>
        {long && (
          <button
            type="button"
            onClick={toggle}
            className="text-[11px] text-muted-foreground/70 hover:text-foreground transition-colors"
          >
            {isOpen ? 'Show less' : `Show full (${text.length.toLocaleString()} chars)`}
          </button>
        )}
      </div>
      <pre
        data-search-part={searchPart}
        className={cn(
          'overflow-auto whitespace-pre-wrap break-all rounded-md border p-2 text-xs',
          isOpen ? 'max-h-[60vh]' : 'max-h-48',
          'border-border/50 bg-background/80 text-muted-foreground',
        )}
      >
        {text}
      </pre>
    </div>
  )
}

const TOOL_ICONS: Record<string, LucideIcon> = {
  Task:          Bot,
  WebSearch:     Search,
  WebFetch:      Globe,
  EnterPlanMode: ClipboardList,
  ExitPlanMode:  CheckCircle2,
  TodoWrite:     ListTodo,
}

function ToolIcon({ name, color }: { name: string; color: string }) {
  const Icon = TOOL_ICONS[name] ?? (isMcpTool(name) ? Plug : Wrench)
  return <Icon className="h-3.5 w-3.5 shrink-0 opacity-80" style={{ color }} />
}

export function ToolCallBadge({ tool, failed = false, inInput = false }: { tool: ToolCall; failed?: boolean; inInput?: boolean }) {
  const { open: isExpanded, toggle } = useSearchDisclosure(inInput)
  const color = toolBarColor(tool.name)
  const arg = toolCallArg(tool)

  return (
    <div
      className="overflow-hidden rounded-md border text-sm font-mono"
      style={{
        borderColor: categoryColorMix(color, 32),
        backgroundColor: categoryColorMix(color, 9),
      }}
    >
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={toggle}
        className={cn(
          'h-auto min-h-8 w-full justify-between gap-2 rounded-none border-0 bg-transparent px-2.5 py-2 text-left shadow-none hover:bg-muted/50',
          'font-mono text-sm'
        )}
        style={{ color: 'var(--foreground)' }}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          <ToolIcon name={tool.name} color={color} />
          <span data-search-part={callPart(tool.id)} className="contents">
            <span className="font-bold" style={{ color }}>
              {toolDisplayName(tool.name)}
            </span>
            {arg ? <>{' '}<span className="truncate text-muted-foreground">{arg}</span></> : null}
          </span>
          {failed ? (
            <span className="shrink-0 rounded-sm border border-tap-bad/30 bg-tap-bad/10 px-1.5 py-0 text-[10px] font-semibold uppercase tracking-wide text-tap-bad">
              Error
            </span>
          ) : null}
        </span>
        <ChevronDown
          className={cn('h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200', isExpanded && 'rotate-180')}
        />
      </Button>
      {isExpanded && (
        <div className="space-y-2 border-t px-2.5 py-2.5" style={{ borderColor: categoryColorMix(color, 24) }}>
          <ExpandableBlock
            label="Input"
            text={toolInputJson(tool)}
            autoOpen={inInput}
            searchPart={inputPart(tool.id)}
          />
        </div>
      )}
    </div>
  )
}
