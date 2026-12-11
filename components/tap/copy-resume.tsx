'use client'

import { useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { cn } from '@/lib/utils'

const RESET_MS = 1500

export function CopyResume({ sessionId, title, className }: { sessionId: string; title: string; className?: string }) {
  const [copied, setCopied] = useState(false)

  async function copy() {
    await navigator.clipboard.writeText(`claude --resume ${sessionId}`)
    setCopied(true)
    window.setTimeout(() => setCopied(false), RESET_MS)
  }

  const Icon = copied ? Check : Copy
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={`Copy the command that resumes ${title}`}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-mono text-xs text-muted-foreground transition-[color,background-color,opacity,scale] duration-150 ease-out hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring active:scale-[0.97]',
        className,
      )}
    >
      <Icon aria-hidden className="size-3.5" />
      <span aria-live="polite">{copied ? 'copied' : 'resume'}</span>
    </button>
  )
}
