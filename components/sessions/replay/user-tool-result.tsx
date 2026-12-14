'use client'

import { useSearchDisclosure } from './use-search-disclosure'
import { cn } from '@/lib/utils'
import { formatPathForUi, parseToolResultMessage } from '@/lib/tool-display'
import { AlertCircle, CheckCircle2, FileEdit, FileText, Info } from 'lucide-react'

interface Props {
  content: string
  isError: boolean
  matched?: boolean
  searchPart?: string
}

export function UserToolResult({ content, isError, matched = false, searchPart }: Props) {
  const parsed = parseToolResultMessage(content)
  const { open: isExpanded, toggle } = useSearchDisclosure(matched)

  if (isError) {
    const longErr = content.length > 600
    return (
      <div className="flex gap-2.5 rounded-xl border border-tap-bad/25 bg-tap-bad/10 px-3 py-2.5 text-left">
        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-tap-bad" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-tap-bad/90">Tool error</p>
            {longErr && (
              <button
                type="button"
                onClick={toggle}
                className="text-[11px] text-tap-bad/70 hover:text-tap-bad transition-colors"
              >
                {isExpanded ? 'Show less' : `Show full (${content.length.toLocaleString()} chars)`}
              </button>
            )}
          </div>
          <pre
            data-search-part={searchPart}
            className={cn(
              'mt-1 overflow-auto whitespace-pre-wrap wrap-break-word font-mono text-[12px] leading-relaxed text-foreground/90',
              longErr && !isExpanded && 'max-h-32',
              longErr && isExpanded && 'max-h-[60vh]',
            )}
          >
            {content}
          </pre>
        </div>
      </div>
    )
  }

  if (parsed.kind === 'file_updated') {
    return (
      <div className="flex gap-2.5 rounded-xl border border-tap-good/20 bg-tap-good/6 px-3 py-2.5 text-left">
        <FileEdit className="mt-0.5 h-4 w-4 shrink-0 text-tap-good" />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[13px] font-medium text-foreground">File updated</span>
            <CheckCircle2 className="h-3.5 w-3.5 text-tap-good/90" aria-hidden />
          </div>
          <div data-search-part={searchPart} className="space-y-1">
            <p
              className="break-all font-mono text-[12px] leading-snug text-foreground/85"
              title={parsed.path}
            >
              {formatPathForUi(parsed.path)}
            </p>
            {parsed.note ? (
              <>
                {' '}
                <p className="flex gap-1.5 text-[11px] leading-relaxed text-muted-foreground">
                  <Info className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground/50" />
                  <span>{parsed.note}</span>
                </p>
              </>
            ) : null}
          </div>
        </div>
      </div>
    )
  }

  if (parsed.kind === 'file_written') {
    return (
      <div className="flex gap-2.5 rounded-xl border border-tap-series-2/20 bg-tap-series-2/6 px-3 py-2.5 text-left">
        <FileText className="mt-0.5 h-4 w-4 shrink-0 text-tap-series-2" />
        <div className="min-w-0 flex-1 space-y-1">
          <span className="text-[13px] font-medium text-foreground">File written</span>
          <div data-search-part={searchPart} className="space-y-1">
            <p className="break-all font-mono text-[12px] leading-snug text-foreground/85" title={parsed.path}>
              {formatPathForUi(parsed.path)}
            </p>
            {parsed.note ? <>{' '}<p className="text-[11px] text-muted-foreground">{parsed.note}</p></> : null}
          </div>
        </div>
      </div>
    )
  }

  if (parsed.kind === 'file_read') {
    return (
      <div className="flex gap-2.5 rounded-xl border border-border/60 bg-muted/30 px-3 py-2.5 text-left">
        <FileText className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0 flex-1 space-y-1">
          <span className="text-[13px] font-medium text-foreground/90">File read</span>
          <div data-search-part={searchPart} className="space-y-1">
            <p className="break-all font-mono text-[12px] leading-snug text-muted-foreground" title={parsed.path}>
              {formatPathForUi(parsed.path)}
            </p>
            {parsed.note ? <>{' '}<p className="text-[11px] text-muted-foreground/80">{parsed.note}</p></> : null}
          </div>
        </div>
      </div>
    )
  }

  const text = parsed.text
  const long = text.length > 320

  return (
    <div
      className={cn(
        'rounded-xl border border-border/50 bg-muted/35 px-3 py-2.5 text-left',
        'text-[13px] leading-relaxed text-foreground/85'
      )}
    >
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground/70">Result</p>
        {long && (
          <button
            type="button"
            onClick={toggle}
            className="text-[11px] text-muted-foreground/70 hover:text-foreground transition-colors"
          >
            {isExpanded ? 'Show less' : `Show full (${text.length.toLocaleString()} chars)`}
          </button>
        )}
      </div>
      <pre
        data-search-part={searchPart}
        className={cn(
          'mt-1.5 overflow-auto whitespace-pre-wrap wrap-break-word font-mono text-[12px] leading-relaxed',
          long && !isExpanded && 'max-h-32',
          long && isExpanded && 'max-h-[60vh]',
        )}
      >
        {text}
      </pre>
    </div>
  )
}
