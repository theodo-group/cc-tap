import type { ToolCall } from '@/types/claude'
import { toolDisplayName } from '@/lib/tool-categories'

function truncate(s: string, n = 80): string {
  return s.length > n ? s.slice(0, n) + '…' : s
}

export function toolCallArg(tool: ToolCall): string {
  const inp = tool.input ?? {}
  if (inp.command) return String(inp.command).slice(0, 60)
  if (inp.file_path) return String(inp.file_path).split('/').slice(-2).join('/')
  if (inp.path) return String(inp.path).split('/').slice(-2).join('/')
  if (inp.pattern) return String(inp.pattern).slice(0, 60)
  if (inp.query) return String(inp.query).slice(0, 60)
  if (inp.url) return String(inp.url).slice(0, 60)
  if (inp.description) return String(inp.description).slice(0, 60)
  const keys = Object.keys(inp)
  if (keys.length > 0) return truncate(String(inp[keys[0]]))
  return ''
}

export function toolCallHeaderText(tool: ToolCall): string {
  const arg = toolCallArg(tool)
  const name = toolDisplayName(tool.name)
  return arg ? `${name} ${arg}` : name
}

export function toolInputJson(tool: ToolCall): string {
  return JSON.stringify(tool.input, null, 2)
}

export type ParsedToolResult =
  | { kind: 'file_updated'; path: string; note?: string }
  | { kind: 'file_written'; path: string; note?: string }
  | { kind: 'file_read'; path: string; note?: string }
  | { kind: 'plain'; text: string }

function restAfterAction(s: string, idx: number, needleLen: number): string | undefined {
  let rest = s.slice(idx + needleLen).trim()
  rest = rest.replace(/^\.\s*/, '').trim()
  if (rest.startsWith('(') && rest.endsWith(')')) {
    rest = rest.slice(1, -1).trim()
  }
  return rest || undefined
}

export function parseToolResultMessage(raw: string): ParsedToolResult {
  const s = raw.trim()
  if (!s) return { kind: 'plain', text: raw }

  const prefix = 'The file '

  const needles: Array<{ needle: string; kind: 'file_updated' | 'file_written' | 'file_read' }> = [
    { needle: ' has been updated successfully', kind: 'file_updated' },
    { needle: ' has been written successfully', kind: 'file_written' },
    { needle: ' has been written.', kind: 'file_written' },
    { needle: ' was read successfully', kind: 'file_read' },
    { needle: ' has been read.', kind: 'file_read' },
  ]

  if (s.startsWith(prefix)) {
    for (const { needle, kind } of needles) {
      const i = s.indexOf(needle)
      if (i <= prefix.length) continue
      const path = s.slice(prefix.length, i).trim()
      if (!path) continue
      const note = restAfterAction(s, i, needle.length)
      if (kind === 'file_updated') return { kind: 'file_updated', path, note }
      if (kind === 'file_written') return { kind: 'file_written', path, note }
      return { kind: 'file_read', path, note }
    }
  }

  return { kind: 'plain', text: s }
}

export function formatPathForUi(path: string, max = 100): string {
  if (path.length <= max) return path
  const parts = path.split('/')
  if (parts.length <= 2) return path.slice(0, max - 1) + '…'
  const file = parts[parts.length - 1] ?? path
  const start = parts.slice(0, 2).join('/')
  return `${start}/…/${file}`
}

export function toolResultShownText(content: string, isError: boolean): string {
  if (isError) return content
  const parsed = parseToolResultMessage(content)
  if (parsed.kind === 'plain') return parsed.text
  const path = formatPathForUi(parsed.path)
  return parsed.note ? `${path} ${parsed.note}` : path
}
