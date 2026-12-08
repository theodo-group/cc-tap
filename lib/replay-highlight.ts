export const REPLAY_HIGHLIGHTS = { hit: 'replay-hit', current: 'replay-hit-current' } as const
export const DRAWER_HIGHLIGHTS = { hit: 'drawer-hit', current: 'drawer-hit-current' } as const

export interface HighlightNames { hit: string; current: string }

export interface PaintOptions {
  caseSensitive?: boolean
  names?: HighlightNames
  find: (uuid: string) => HTMLElement | null
  current?: OccurrenceTarget & { uuid: string }
}

const MAX_RANGES = 4000

type Registry = Map<string, Highlight> | undefined

function registry(): Registry {
  return typeof CSS !== 'undefined' && 'highlights' in CSS
    ? (CSS.highlights as unknown as Map<string, Highlight>)
    : undefined
}

export function clearHighlights(names: HighlightNames = REPLAY_HIGHLIGHTS): void {
  const reg = registry()
  if (!reg) return
  reg.delete(names.hit)
  reg.delete(names.current)
}

export interface FlatPiece {
  rawIndex: number
  flatStart: number
  flatEnd: number
  dropsLeadingSpace: boolean
}

const SPACE = /\s/

export function flattenPieces(raws: readonly string[]): { flat: string; pieces: FlatPiece[] } {
  const pieces: FlatPiece[] = []
  let flat = ''
  let dropNextSpace = true
  for (let rawIndex = 0; rawIndex < raws.length; rawIndex++) {
    const raw = raws[rawIndex]
    if (!raw) continue
    const flatStart = flat.length
    const dropsLeadingSpace = dropNextSpace
    let out = ''
    for (let i = 0; i < raw.length; i++) {
      const c = raw[i]
      if (SPACE.test(c)) {
        if (dropNextSpace) continue
        out += ' '
        dropNextSpace = true
        continue
      }
      out += c
      dropNextSpace = false
    }
    if (!out) continue
    flat += out
    pieces.push({ rawIndex, flatStart, flatEnd: flat.length, dropsLeadingSpace })
  }
  return { flat, pieces }
}

function rawOffsetInPiece(raw: string, piece: FlatPiece, flatIndex: number): number | null {
  let seen = piece.flatStart
  let dropNextSpace = piece.dropsLeadingSpace
  for (let i = 0; i < raw.length; i++) {
    const isSpace = SPACE.test(raw[i])
    if (isSpace && dropNextSpace) continue
    if (seen === flatIndex) return i
    seen++
    dropNextSpace = isSpace
  }
  return null
}

export function locateFlat(pieces: readonly FlatPiece[], raws: readonly string[], index: number): { piece: number; offset: number } | null {
  let lo = 0
  let hi = pieces.length - 1
  while (lo <= hi) {
    const mid = (lo + hi) >> 1
    const p = pieces[mid]
    if (index < p.flatStart) { hi = mid - 1; continue }
    if (index >= p.flatEnd) { lo = mid + 1; continue }
    const offset = rawOffsetInPiece(raws[p.rawIndex], p, index)
    return offset === null ? null : { piece: p.rawIndex, offset }
  }
  return null
}

export function flatMatches(flat: string, terms: readonly string[], budget: number, caseSensitive = false): Array<{ start: number; end: number }> {
  const out: Array<{ start: number; end: number }> = []
  const hay = caseSensitive ? flat : flat.toLowerCase()
  for (const term of terms) {
    if (!term) continue
    for (let i = hay.indexOf(term); i >= 0; i = hay.indexOf(term, i + term.length)) {
      out.push({ start: i, end: i + term.length })
      if (out.length >= budget) return out
    }
  }
  return out
}

function textNodes(root: HTMLElement): Text[] {
  const nodes: Text[] = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) nodes.push(n as Text)
  return nodes
}

function toRange(nodes: readonly Text[], raws: readonly string[], pieces: readonly FlatPiece[], { start, end }: { start: number; end: number }): Range | undefined {
  const from = locateFlat(pieces, raws, start)
  const last = locateFlat(pieces, raws, end - 1)
  if (!from || !last) return undefined
  const range = document.createRange()
  range.setStart(nodes[from.piece], from.offset)
  range.setEnd(nodes[last.piece], last.offset + 1)
  return range
}

export function termRanges(root: HTMLElement, terms: readonly string[], budget: number, caseSensitive = false): Range[] {
  const nodes = textNodes(root)
  const raws = nodes.map(n => n.nodeValue ?? '')
  const { flat, pieces } = flattenPieces(raws)
  const ranges: Range[] = []
  for (const match of flatMatches(flat, terms, budget, caseSensitive)) {
    const range = toRange(nodes, raws, pieces, match)
    if (range) ranges.push(range)
  }
  return ranges
}

export function nthFlatMatch(flat: string, terms: readonly string[], n: number, caseSensitive = false): { start: number; end: number } | undefined {
  const matches = flatMatches(flat, terms, Infinity, caseSensitive).sort((a, b) => a.start - b.start)
  return matches[Math.min(n, matches.length - 1)]
}

export function nthTermRange(root: HTMLElement, terms: readonly string[], n: number, caseSensitive = false): Range | undefined {
  const nodes = textNodes(root)
  const raws = nodes.map(n => n.nodeValue ?? '')
  const { flat, pieces } = flattenPieces(raws)
  const match = nthFlatMatch(flat, terms, n, caseSensitive)
  return match && toRange(nodes, raws, pieces, match)
}

export const searchPartSelector = (part: string) => `[data-search-part="${CSS.escape(part)}"]`

export interface OccurrenceTarget {
  part: string
  ordinal: number
}

export function occurrenceRange(turn: HTMLElement, { part, ordinal }: OccurrenceTarget, terms: readonly string[], caseSensitive = false): Range | undefined {
  const holder = turn.querySelector<HTMLElement>(searchPartSelector(part))
  return holder ? nthTermRange(holder, terms, ordinal, caseSensitive) : undefined
}

const sameRange = (a: Range, b: Range) =>
  a.compareBoundaryPoints(Range.START_TO_START, b) === 0 && a.compareBoundaryPoints(Range.END_TO_END, b) === 0

export function paintHighlights(
  uuids: readonly string[],
  terms: readonly string[],
  { caseSensitive = false, names = REPLAY_HIGHLIGHTS, find, current }: PaintOptions,
): void {
  const reg = registry()
  if (terms.length === 0) { clearHighlights(names); return }

  if (!reg) return
  const hit = new Highlight()
  const now = new Highlight()
  const currentTurn = current ? find(current.uuid) : null
  const currentRange = current && currentTurn ? occurrenceRange(currentTurn, current, terms, caseSensitive) : undefined
  if (currentRange) now.add(currentRange)
  let budget = MAX_RANGES
  for (const uuid of uuids) {
    const el = find(uuid)
    if (!el || budget <= 0) continue
    for (const range of termRanges(el, terms, budget, caseSensitive)) {
      if (!currentRange || !sameRange(range, currentRange)) hit.add(range)
    }
    budget = MAX_RANGES - (hit.size + now.size)
  }
  reg.set(names.hit, hit)
  reg.set(names.current, now)
}

function scrollBoxes(range: Range): HTMLElement[] {
  const boxes: HTMLElement[] = []
  for (let el = range.startContainer.parentElement; el; el = el.parentElement) {
    const overflow = getComputedStyle(el).overflowY
    if ((overflow === 'auto' || overflow === 'scroll') && el.scrollHeight > el.clientHeight + 1) boxes.push(el)
  }
  return boxes
}

const within = (mark: DOMRect, top: number, bottom: number) => mark.top >= top && mark.bottom <= bottom

export function isRangeInView(range: Range): boolean {
  const mark = range.getBoundingClientRect()
  if (!within(mark, 0, window.innerHeight)) return false
  return scrollBoxes(range).every(box => {
    const frame = box.getBoundingClientRect()
    return within(mark, frame.top, frame.bottom)
  })
}

export function scrollRangeIntoView(range: Range): void {
  for (const box of scrollBoxes(range)) {
    const mark = range.getBoundingClientRect()
    const frame = box.getBoundingClientRect()
    box.scrollTop += (mark.top - frame.top) - Math.max(0, (frame.height - mark.height) / 2)
  }
  const mark = range.getBoundingClientRect()
  if (mark.top < 0 || mark.bottom > window.innerHeight) {
    window.scrollBy({ top: mark.top - window.innerHeight / 2 })
  }
}
