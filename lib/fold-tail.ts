export interface RankedRow {
  key: string
  label: string
  value: number
  folded?: number
}

export function foldTail(rows: RankedRow[], keep: number, otherLabel = 'Everything else'): RankedRow[] {
  const sorted = [...rows].filter(r => r.value > 0).sort((a, b) => b.value - a.value)
  if (sorted.length <= keep + 1) return sorted
  const head = sorted.slice(0, keep)
  const tail = sorted.slice(keep)
  return [...head, { key: '__other__', label: otherLabel, value: tail.reduce((sum, r) => sum + r.value, 0), folded: tail.length }]
}

/** Rows that add up to `total`: what the rows leave out joins the folded row, which then no longer knows how many it holds */
export function accountForTotal(rows: RankedRow[], total: number, otherLabel = 'Everything else'): RankedRow[] {
  const missing = total - rows.reduce((sum, r) => sum + r.value, 0)
  if (!(missing >= 0.005)) return rows
  const other = rows.find(r => r.key === '__other__')
  const kept = rows.filter(r => r.key !== '__other__')
  return [...kept, { key: '__other__', label: otherLabel, value: (other?.value ?? 0) + missing }]
}

const SCRATCH_PATH_PARTS = ['/private/tmp/', '/tmp/', '/Application Support/Claude/', '/scratch-']

export function isScratchProject(projectPath: string): boolean {
  return SCRATCH_PATH_PARTS.some(part => projectPath.includes(part))
}

export function groupScratchProjects(rows: RankedRow[], label = 'Scratch and temp folders'): RankedRow[] {
  const scratch = rows.filter(r => isScratchProject(r.key))
  if (scratch.length < 2) return rows
  const rest = rows.filter(r => !isScratchProject(r.key))
  return [...rest, { key: '__scratch__', label, value: scratch.reduce((sum, r) => sum + r.value, 0), folded: scratch.length }]
}
