'use client'

import { useEffect, useRef, useState } from 'react'
import { Check, Copy, Download, ImageIcon, RotateCcw, Share2 } from 'lucide-react'
import { apiFetch } from '@/lib/base-path'
import type { WrappedData } from '@/lib/wrapped'
import { shareCaption } from '@/lib/wrapped'
import { readWrapped, wrappedKeys, writeWrapped } from '@/lib/wrapped-storage'
import { RecapCard, cardToPng } from '@/components/wrapped/recap-card'


/** The logo as a data URL, so it survives the SVG-to-canvas export. */
function useLogoDataUrl(): string | null {
  const [logo, setLogo] = useState<string | null>(null)
  useEffect(() => {
    let active = true
    apiFetch('/logo.png')
      .then(r => {
        if (!r.ok || !(r.headers.get('content-type') ?? '').startsWith('image/')) throw new Error('no logo')
        return r.blob()
      })
      .then(blob => new Promise<string>((resolve, reject) => {
        const fr = new FileReader()
        fr.onload = () => resolve(fr.result as string)
        fr.onerror = () => reject(new Error('logo read failed'))
        fr.readAsDataURL(blob)
      }))
      .then(url => { if (active) setLogo(url) })
      .catch(() => {})
    return () => { active = false }
  }, [])
  return logo
}

export function SharePanel({ data, onReplay }: { data: WrappedData; onReplay?: () => void }) {
  const svgRef = useRef<SVGSVGElement | null>(null)
  const logo = useLogoDataUrl()
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [canShareFiles, setCanShareFiles] = useState(false)
  const caption = shareCaption(data)

  useEffect(() => {
    const id = setTimeout(() => {
      setName(readWrapped(wrappedKeys.name) ?? '')
      setCanShareFiles(typeof navigator.canShare === 'function'
        && navigator.canShare({ files: [new File([], 'card.png', { type: 'image/png' })] }))
    }, 0)
    return () => clearTimeout(id)
  }, [])

  function rename(value: string) {
    setName(value)
    writeWrapped(wrappedKeys.name, value)
  }

  function flash(message: string) {
    setNote(message)
    setTimeout(() => setNote(null), 2600)
  }

  async function withPng(action: (png: Blob) => Promise<void> | void, done: string) {
    if (!svgRef.current) return
    setBusy(true)
    try {
      await action(await cardToPng(svgRef.current))
      flash(done)
    } catch (err) {
      // A dismissed share sheet is the viewer changing their mind, not a failure.
      if (!(err instanceof DOMException && err.name === 'AbortError')) flash('That did not work in this browser. Try Download.')
    } finally {
      setBusy(false)
    }
  }

  const fileName = `claude-code-wrapped-${data.year}.png`

  const download = () => withPng(png => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(png)
    a.download = fileName
    a.click()
    URL.revokeObjectURL(a.href)
  }, 'Saved to your downloads.')

  const copyImage = () => withPng(
    png => navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]),
    'Image copied. Paste it into your post.',
  )

  const nativeShare = () => withPng(
    png => navigator.share({ files: [new File([png], fileName, { type: 'image/png' })], text: caption }),
    'Shared.',
  )

  async function copyCaption() {
    try {
      await navigator.clipboard.writeText(caption)
      flash('Caption copied.')
    } catch {
      flash('Could not reach the clipboard.')
    }
  }

  const text = encodeURIComponent(caption)

  return (
    <div className="flex h-full min-h-0 flex-col gap-5 overflow-y-auto p-5 text-wrapped-cream sm:p-8 lg:flex-row lg:items-center lg:justify-center lg:gap-12 lg:overflow-hidden">
      <div className="flex min-h-0 shrink-0 items-center justify-center lg:h-full lg:shrink">
        <RecapCard
          data={data}
          name={name.trim()}
          logoDataUrl={logo}
          svgRef={svgRef}
          className="wr-pop block h-auto w-full max-w-[420px] rounded-xl shadow-2xl ring-1 ring-wrapped-white/15 lg:h-full lg:max-h-[760px] lg:w-auto lg:max-w-none"
        />
      </div>

      <div className="flex w-full max-w-sm shrink-0 flex-col gap-4">
        <div className="wr-in" style={{ '--d': '300ms' } as React.CSSProperties}>
          <h2 className="text-3xl font-black tracking-tight">That’s your {data.year}.</h2>
          <p className="mt-1 text-sm text-wrapped-white/65">
            Post the card. Whoever sees it is one <code className="font-mono text-wrapped-amber">npx cc-tap wrapped</code> away from their own.
          </p>
          {data.mastery.rank === 'G' && (
            <p className="mt-2 text-xs italic text-wrapped-amber">
              Rank G? Nobody gets rank G. We are not saying a JSONL was edited. We are just not ruling it out.
            </p>
          )}
        </div>

        <div className="wr-in flex flex-col gap-2" style={{ '--d': '500ms' } as React.CSSProperties}>
          <label htmlFor="wr-name" className="text-xs font-semibold uppercase tracking-wider text-wrapped-white/55">Name on the card</label>
          <input
            id="wr-name"
            value={name}
            onChange={e => rename(e.target.value)}
            placeholder="Optional"
            maxLength={22}
            className="rounded-xl border-2 border-wrapped-white/20 bg-wrapped-white/5 px-3 py-2 text-sm text-wrapped-cream outline-none placeholder:text-wrapped-white/35 focus:border-wrapped-amber"
          />
        </div>

        <div className="wr-in grid grid-cols-2 gap-3" style={{ '--d': '700ms' } as React.CSSProperties}>
          <button type="button" className="wr-btn wr-btn-primary col-span-2" onClick={download} disabled={busy}>
            <Download className="size-4" /> Download the card
          </button>
          <button type="button" className="wr-btn" onClick={copyImage} disabled={busy}>
            <ImageIcon className="size-4" /> Copy image
          </button>
          <button type="button" className="wr-btn" onClick={copyCaption}>
            <Copy className="size-4" /> Copy caption
          </button>
          {canShareFiles && (
            <button type="button" className="wr-btn col-span-2" onClick={nativeShare} disabled={busy}>
              <Share2 className="size-4" /> Share…
            </button>
          )}
          <a className="wr-btn wr-btn-ghost" href={`https://x.com/intent/post?text=${text}`} target="_blank" rel="noopener noreferrer">
            Post on X
          </a>
          <a className="wr-btn wr-btn-ghost" href={`https://www.linkedin.com/feed/?shareActive=true&text=${text}`} target="_blank" rel="noopener noreferrer">
            Post on LinkedIn
          </a>
        </div>

        <p className="min-h-5 text-sm text-wrapped-amber" role="status">
          {note && <span className="inline-flex items-center gap-1.5"><Check className="size-4" /> {note}</span>}
        </p>

        <p className="text-xs leading-relaxed text-wrapped-white/45">
          X and LinkedIn open with the caption filled in: copy the image first, then paste it into the post.
          The card holds only the totals you see. No prompts, no file paths.
        </p>

        {onReplay && (
          <button type="button" className="wr-btn wr-btn-ghost self-start" onClick={onReplay}>
            <RotateCcw className="size-4" /> Watch it again
          </button>
        )}
      </div>
    </div>
  )
}
