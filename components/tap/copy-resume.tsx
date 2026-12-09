'use client'

import { useState } from 'react'
import { Check, Copy } from 'lucide-react'

const RESET_MS = 1500

export function CopyResume({ sessionId, title }: { sessionId: string; title: string }) {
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
      className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 font-mono text-xs text-tap-ink-2 transition-[color,background-color,scale] duration-150 hover:bg-tap-sunken hover:text-tap-ink focus-visible:outline-2 focus-visible:outline-tap-accent active:scale-[0.97]"
    >
      <Icon aria-hidden className="size-3.5" />
      <span aria-live="polite">{copied ? 'copied' : 'resume'}</span>
    </button>
  )
}
