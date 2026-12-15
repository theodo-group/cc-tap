'use client'

import { memo } from 'react'
import { ToolCallBadge } from './tool-call-badge'
import { CompactionCard } from './compaction-card'
import { AssistantMarkdown } from './assistant-markdown'
import { UserToolResult } from './user-tool-result'
import { useSearchDisclosure } from './use-search-disclosure'
import { formatCost, formatTokens, formatDurationMs } from '@/lib/decode'
import { modelLabel } from '@/lib/model-label'
import type { ReplayTurn, CompactionEvent } from '@/types/claude'
import { resultPart, type TurnMatch } from '@/lib/replay-search'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { ChevronDown, ChevronUp, Brain, Clock, Coins, Bot } from 'lucide-react'

function SidechainBadge() {
  return (
    <Badge
      variant="outline"
      className="text-[11px] px-1.5 py-0 h-5 gap-1 text-tap-series-4 border-tap-series-4/30 bg-tap-series-4/10"
    >
      <Bot className="w-3 h-3" /> sub-agent
    </Badge>
  )
}

const ASSISTANT_COLLAPSE_THRESHOLD = 900

interface TurnCardProps {
  turn: ReplayTurn
  turnNumber: number
  compactionBefore?: CompactionEvent
  toolResults: Map<string, { content: string; is_error: boolean }>
  match?: TurnMatch
}

function TokenBreakdown({ turn }: { turn: ReplayTurn }) {
  if (!turn.usage) return null
  const u = turn.usage
  const items = [
    u.input_tokens       ? { label: 'In',     value: u.input_tokens,       color: 'var(--tap-series-2)' } : null,
    u.output_tokens      ? { label: 'Out',    value: u.output_tokens,      color: 'var(--primary)' } : null,
    u.cache_creation_input_tokens ? { label: 'cW', value: u.cache_creation_input_tokens, color: 'var(--tap-series-4)' } : null,
    u.cache_read_input_tokens     ? { label: 'cR', value: u.cache_read_input_tokens,     color: 'var(--tap-good)' } : null,
  ].filter(Boolean) as { label: string; value: number; color: string }[]

  if (items.length === 0) return null

  return (
    <div className="flex items-center gap-1 flex-wrap">
      <Coins className="w-3 h-3 text-muted-foreground/50 shrink-0" />
      {items.map(({ label, value, color }) => (
        <span
          key={label}
          className="text-[11px] font-mono px-1.5 py-0.5 rounded-sm border border-border/50 bg-muted/50"
          style={{ color }}
        >
          {label}:{formatTokens(value)}
        </span>
      ))}
      {turn.estimated_cost ? (
        <span className="text-[11px] font-mono text-primary px-1 py-0.5">
          {formatCost(turn.estimated_cost)}
        </span>
      ) : null}
    </div>
  )
}

function UserTurnCardView({ turn, compactionBefore, match }: TurnCardProps) {
  return (
    <div>
      {compactionBefore && <CompactionCard event={compactionBefore} />}

      <div className={cn('mb-5 flex flex-col items-end gap-1.5', turn.is_sidechain && 'pl-6 border-l-2 border-tap-series-4/25')}>
        <span className="flex items-center gap-2 text-[11px] text-muted-foreground/40 pr-1">
          {turn.is_sidechain && <SidechainBadge />}
          {new Date(turn.timestamp).toLocaleTimeString()}
        </span>

        {turn.text && (
          <div className="max-w-[85%] bg-primary/10 border border-primary/20 rounded-xl rounded-tr-sm px-4 py-3">
            <p data-search-part="text" className="text-sm text-foreground/90 whitespace-pre-wrap leading-relaxed">
              {turn.text}
            </p>
          </div>
        )}

        {turn.tool_results && turn.tool_results.length > 0 && (
          <div className="flex w-full max-w-[90%] flex-col gap-2">
            {turn.tool_results.map(r => (
              <UserToolResult key={r.tool_use_id} content={r.content} isError={r.is_error} matched={match?.results.has(r.tool_use_id)} searchPart={resultPart(r.tool_use_id)} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function AssistantTurnCardView({ turn, turnNumber, toolResults, match }: TurnCardProps) {
  const inThinking = match?.thinking ?? false
  const { open: isThinkingOpen, toggle: toggleThinking } = useSearchDisclosure(inThinking)
  const { open: isExpanded, toggle: toggleExpanded } = useSearchDisclosure(match?.text ?? false)

  const modelShort = (turn.model && modelLabel(turn.model)) ?? turn.model ?? 'Claude'

  const textToShow = turn.text ?? ''
  const needsExpandToggle = textToShow.length > ASSISTANT_COLLAPSE_THRESHOLD

  return (
    <div className={cn('mb-6 flex flex-col gap-1.5', turn.is_sidechain && 'pl-6 border-l-2 border-tap-series-4/25')}>
      <div className="flex items-center gap-2 flex-wrap">
        <div className="flex items-center gap-1.5">
          <div className="w-6 h-6 rounded-full bg-primary/20 border border-primary/30 flex items-center justify-center shrink-0">
            <span className="text-[10px] font-bold text-primary">C</span>
          </div>
          <span className="text-xs font-semibold text-primary/80">Claude</span>
        </div>
        {turn.is_sidechain && <SidechainBadge />}
        <Badge variant="outline" className="text-[11px] px-1.5 py-0 h-5 font-mono">
          {modelShort}
        </Badge>
        <span className="text-[11px] text-muted-foreground/30">#{turnNumber}</span>
        {turn.turn_duration_ms && (
          <span className="text-[11px] text-muted-foreground/40 flex items-center gap-1">
            <Clock className="w-3 h-3" />
            {formatDurationMs(turn.turn_duration_ms)}
          </span>
        )}
      </div>

      {turn.has_thinking && !turn.thinking_text && (
        <p className="ml-8 flex items-center gap-1.5 px-2 py-1.5 text-xs text-muted-foreground">
          <Brain className="h-3.5 w-3.5 shrink-0 text-tap-series-2" />
          <span className="font-medium text-tap-series-2">Extended thinking</span>
          <span>· Claude Code kept no text for it in the transcript</span>
        </p>
      )}

      {turn.thinking_text && (
        <div className="ml-8">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-auto gap-1.5 px-2 py-1.5 text-xs font-medium text-tap-series-2 hover:bg-tap-series-2/10 hover:text-tap-series-2"
            onClick={toggleThinking}
            aria-expanded={isThinkingOpen}
          >
            <Brain className="h-3.5 w-3.5 shrink-0" />
            Extended thinking
            <ChevronDown
              className={cn('h-3.5 w-3.5 shrink-0 transition-transform duration-200', isThinkingOpen && 'rotate-180')}
            />
          </Button>
          {isThinkingOpen && (
            <div className="mt-1 bg-tap-series-2/10 border border-tap-series-2/25 rounded-xl px-4 py-3">
              <pre data-search-part="thinking" className="text-xs text-muted-foreground whitespace-pre-wrap max-h-56 overflow-auto leading-relaxed">
                {inThinking ? turn.thinking_text : turn.thinking_text.slice(0, 3000)}
                {!inThinking && turn.thinking_text.length > 3000 && (
                  <span className="text-tap-series-2/40"> …[{(turn.thinking_text.length - 3000).toLocaleString()} more chars]</span>
                )}
              </pre>
            </div>
          )}
        </div>
      )}

      {turn.tool_calls && turn.tool_calls.length > 0 && (
        <div className="ml-8 space-y-1">
          {turn.tool_calls.map(tc => (
            <ToolCallBadge
              key={tc.id}
              tool={tc}
              failed={toolResults.get(tc.id)?.is_error}
              inInput={match?.inputs.has(tc.id)}
            />
          ))}
        </div>
      )}

      {textToShow && (
        <div className="ml-8">
          <div className="rounded-xl rounded-tl-sm border border-border/60 bg-card px-4 py-3">
            <div
              className={cn(
                'relative',
                needsExpandToggle && !isExpanded && 'max-h-112 overflow-hidden'
              )}
            >
              <div data-search-part="text">
                <AssistantMarkdown content={textToShow} />
              </div>
              {needsExpandToggle && !isExpanded && (
                <div
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-linear-to-t from-card to-transparent"
                  aria-hidden
                />
              )}
            </div>
            {needsExpandToggle && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="mt-2 h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
                onClick={toggleExpanded}
              >
                {isExpanded ? (
                  <>
                    <ChevronUp className="h-3 w-3" /> Show less
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3 w-3" /> Show full response
                  </>
                )}
              </Button>
            )}
          </div>
        </div>
      )}

      {turn.usage && (
        <div className="ml-8 mt-0.5">
          <TokenBreakdown turn={turn} />
        </div>
      )}
    </div>
  )
}

export const UserTurnCard = memo(UserTurnCardView)
export const AssistantTurnCard = memo(AssistantTurnCardView)
