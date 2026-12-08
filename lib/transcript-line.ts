import type { UsageFields } from '@/lib/response-usage'

export interface ToolInput {
  [field: string]: unknown
  description?: string
  subagent_type?: string
  model?: string
  prompt?: string
}

export interface ContentBlock {
  type?: string
  text?: string
  thinking?: string
  id?: string
  name?: string
  input?: ToolInput
  tool_use_id?: string
  content?: string | ContentBlock[]
  is_error?: boolean
}

export interface ToolUseBlock extends ContentBlock {
  type: 'tool_use'
  id: string
}

export function isToolUse(block: ContentBlock): block is ToolUseBlock {
  return block.type === 'tool_use'
}

export interface TranscriptMessage {
  id?: string
  model?: string
  usage?: UsageFields
  content?: string | ContentBlock[]
}

export interface CompactMetadata {
  trigger?: 'auto' | 'manual'
  preTokens?: number
  postTokens?: number
  durationMs?: number
}

export interface TranscriptLine {
  type?: string
  subtype?: string
  uuid?: string
  parentUuid?: string | null
  timestamp?: string
  requestId?: string
  isMeta?: boolean
  isCompactSummary?: boolean
  isSidechain?: boolean
  promptSource?: string
  origin?: { kind?: string }
  message?: TranscriptMessage
  toolUseResult?: string | Record<string, unknown>
  durationMs?: number
  slug?: string
  aiTitle?: string
  version?: string
  gitBranch?: string
  summary?: string
  leafUuid?: string
  compactMetadata?: CompactMetadata
  totalCostUSD?: unknown
  modelUsage?: Record<string, { costUSD?: unknown } | null>
  hasUnknownModelCost?: unknown
  startTime?: unknown
}
