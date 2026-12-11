import { useState } from 'react'
import type { CompactionEvent } from '@/types/claude'
import { formatTokens } from '@/lib/decode'

export function CompactionCard({ event }: { event: CompactionEvent }) {
  return (
    <div className="my-3 border border-tap-warn/40 bg-tap-warn/10 rounded-md px-4 py-3">
      <div className="flex items-center gap-2 text-tap-warn text-sm font-bold mb-1">
        <span>⚡</span>
        <span>CONTEXT COMPACTION</span>
        <span className="ml-auto text-tap-warn/70 font-normal">
          {new Date(event.timestamp).toLocaleTimeString()}
        </span>
      </div>
      <div className="flex gap-4 text-sm text-tap-warn/80">
        <span>trigger: <span className="text-tap-warn font-medium">{event.trigger}</span></span>
        <span>context before: <span className="text-tap-warn font-medium">{formatTokens(event.pre_tokens)} tokens</span></span>
      </div>
      {event.summary && <CompactionSummary text={event.summary} />}
    </div>
  )
}

function CompactionSummary({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false)
  return (
    <>
      <p className={`mt-1.5 text-sm text-tap-warn/60 italic ${expanded ? 'whitespace-pre-wrap' : 'line-clamp-2'}`}>
        &ldquo;{text}&rdquo;
      </p>
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setExpanded(e => !e)}
        className="mt-1 text-xs text-tap-warn hover:underline"
      >
        {expanded ? 'Show less' : 'Show full summary'}
      </button>
    </>
  )
}
