import { readJSONLLines } from '@/lib/jsonl'
import { listSubagentFiles, readAgentMeta } from '@/lib/subagent-files'
import { findTerm, foldText, inputText, matchesAll, searchTerms } from '@/lib/search-query'

import type { ContentBlock, TranscriptLine } from '@/lib/transcript-line'

export type SearchScope = 'input' | 'all'

export interface ToolMatch {
  agent_id: string | null
  agent_description?: string
  workflow_id?: string
  timestamp: string
  end_timestamp?: string
  tool: string
  tool_use_id: string
  turn_uuid: string
  snippet: string
  is_error?: boolean
  in_result?: boolean
}

export interface ToolSearchResult {
  query: string
  scope: SearchScope
  total: number
  matches: ToolMatch[]
  truncated: boolean
}

export const MAX_MATCHES = 5000
const SNIPPET_LEN = 160

export function resultText(content: unknown): string {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) return content.map((c: string | ContentBlock) => (typeof c === 'string' ? c : c?.text ?? '')).join('\n')
  return ''
}

export function makeSnippet(text: string, terms: readonly string[], len = SNIPPET_LEN): string {
  const flat = foldText(text, { caseSensitive: true }).trim()
  const hay = flat.toLowerCase()
  let pos = -1
  for (const term of terms) {
    const found = findTerm(hay, term)
    if (found && (pos < 0 || found.start < pos)) pos = found.start
  }
  if (flat.length <= len) return flat
  const start = Math.max(0, Math.min(pos < 0 ? 0 : pos - Math.floor(len / 3), flat.length - len))
  const end = Math.min(flat.length, start + len)
  return (start > 0 ? '…' : '') + flat.slice(start, end) + (end < flat.length ? '…' : '')
}

interface Call {
  id: string
  name: string
  timestamp: string
  turn_uuid: string
  text: string
}

export function scanCalls(lines: TranscriptLine[], withResults: boolean): { calls: Call[]; results: Map<string, { text: string; is_error: boolean; timestamp: string }> } {
  const calls: Call[] = []
  const results = new Map<string, { text: string; is_error: boolean; timestamp: string }>()
  for (const l of lines) {
    if (l.type === 'assistant') {
      const content = Array.isArray(l.message?.content) ? l.message.content : []
      for (const c of content) {
        if (c?.type !== 'tool_use') continue
        calls.push({ id: c.id ?? '', name: c.name ?? '', timestamp: l.timestamp ?? '', turn_uuid: l.uuid ?? '', text: `${c.name ?? ''}\n${inputText(c.input)}` })
      }
    } else if (l.type === 'user') {
      const content = Array.isArray(l.message?.content) ? l.message.content : []
      for (const c of content) {
        if (c?.type !== 'tool_result' || !c.tool_use_id) continue
        results.set(c.tool_use_id, { text: withResults ? resultText(c.content) : '', is_error: c.is_error === true, timestamp: l.timestamp ?? '' })
      }
    }
  }
  return { calls, results }
}

async function readLines(filePath: string): Promise<TranscriptLine[]> {
  const lines: TranscriptLine[] = []
  await readJSONLLines(filePath, l => lines.push(l))
  return lines
}

export async function searchToolCalls(
  jsonlPath: string,
  sessionId: string,
  query: string,
  scope: SearchScope = 'input',
): Promise<ToolSearchResult> {
  const words = searchTerms(query)
  const withResults = scope === 'all'
  const matches: ToolMatch[] = []
  let total = 0
  if (words.length === 0) return { query, scope, total: 0, matches, truncated: false }

  const transcripts: Array<{ agentId: string | null; file: string; description?: string; workflowId?: string }> = [{ agentId: null, file: jsonlPath }]
  for (const f of await listSubagentFiles(jsonlPath, sessionId)) {
    const { description } = await readAgentMeta(f.meta)
    transcripts.push({ agentId: f.id, file: f.jsonl, description, workflowId: f.workflowId })
  }

  for (const t of transcripts) {
    const { calls, results } = scanCalls(await readLines(t.file), withResults)
    for (const c of calls) {
      const inInput = matchesAll(c.text, words)
      const res = results.get(c.id)
      const onlyInResult = !inInput && withResults && !!res && matchesAll(res.text, words)
      if (!inInput && !onlyInResult) continue
      total++
      if (matches.length >= MAX_MATCHES) continue
      matches.push({
        agent_id: t.agentId,
        agent_description: t.description,
        workflow_id: t.workflowId,
        timestamp: c.timestamp,
        end_timestamp: res?.timestamp || undefined,
        tool: c.name,
        tool_use_id: c.id,
        turn_uuid: c.turn_uuid,
        snippet: makeSnippet(onlyInResult ? res!.text : c.text.slice(c.name.length + 1), words),
        is_error: res?.is_error || undefined,
        in_result: onlyInResult || undefined,
      })
    }
  }

  matches.sort((a, b) => a.timestamp.localeCompare(b.timestamp))
  return { query, scope, total, matches, truncated: total > matches.length }
}
