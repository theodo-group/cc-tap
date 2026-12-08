export interface SearchOptions {
  caseSensitive?: boolean
  exact?: boolean
}

export const FUZZY_MAX_TEXT = 200_000

export function searchTerms(query: string, { caseSensitive = false, exact = false }: SearchOptions = {}): string[] {
  const cased = caseSensitive ? query : query.toLowerCase()
  if (exact) {
    const term = fold(cased).trim()
    return term ? [term] : []
  }
  const terms: string[] = []
  for (const m of cased.matchAll(/"([^"]*)"|(\S+)/g)) {
    const term = fold(m[1] ?? m[2]).trim()
    if (term) terms.push(term)
  }
  return terms
}

export function fold(text: string): string {
  return text.replace(/\s+/g, ' ')
}

export function foldText(text: string, { caseSensitive = false }: SearchOptions = {}): string {
  const folded = fold(text)
  return caseSensitive ? folded : folded.toLowerCase()
}

export function maxGap(term: string): number {
  return Math.min(6, Math.max(2, Math.ceil(term.length / 2)))
}

function subsequenceEnd(text: string, term: string, start: number): number | null {
  let end = start + 1
  for (let k = 1; k < term.length; k++) {
    const at = text.indexOf(term[k], end)
    if (at < 0) return null
    end = at + 1
  }
  return end
}

export function fuzzyFind(text: string, term: string): { start: number; cost: number } | null {
  const gap = maxGap(term)
  let best: { start: number; cost: number } | null = null
  for (let s = text.indexOf(term[0]); s >= 0; s = text.indexOf(term[0], s + 1)) {
    const end = subsequenceEnd(text, term, s)
    if (end === null) break
    const cost = (end - s) - term.length
    if (cost <= gap && (!best || cost < best.cost)) best = { start: s, cost }
    if (cost === 0) break
  }
  return best
}

export function findTerm(text: string, term: string, exact = false): { start: number; cost: number } | null {
  const at = text.indexOf(term)
  if (at >= 0) return { start: at, cost: 0 }
  const isPhrase = term.includes(' ')
  if (exact || isPhrase || text.length > FUZZY_MAX_TEXT) return null
  return fuzzyFind(text, term)
}

export function matchesAll(text: string, terms: readonly string[], options: SearchOptions = {}): boolean {
  if (terms.length === 0) return false
  const hay = foldText(text, options)
  return terms.every(term => findTerm(hay, term, options.exact) !== null)
}

export function matchesAny(text: string, terms: readonly string[], options: SearchOptions = {}): boolean {
  if (terms.length === 0) return false
  const hay = foldText(text, options)
  return terms.some(term => findTerm(hay, term, options.exact) !== null)
}

export function inputText(input: unknown): string {
  const out: string[] = []
  const walk = (v: unknown) => {
    if (v == null) return
    if (typeof v === 'string') out.push(v)
    else if (typeof v === 'number' || typeof v === 'boolean') out.push(String(v))
    else if (Array.isArray(v)) v.forEach(walk)
    else if (typeof v === 'object') Object.values(v as Record<string, unknown>).forEach(walk)
  }
  walk(input)
  return out.join('\n')
}
