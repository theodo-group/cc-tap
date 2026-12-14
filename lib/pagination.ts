export type PageItem = number | 'gap-start' | 'gap-end'

const SLOTS = 7

export function pageItems(page: number, pageCount: number): PageItem[] {
  if (pageCount <= SLOTS) return Array.from({ length: pageCount }, (_, i) => i + 1)
  const run = SLOTS - 2
  if (page <= run - 1) return [...range(1, run), 'gap-end', pageCount]
  if (page >= pageCount - run + 2) return [1, 'gap-start', ...range(pageCount - run + 1, pageCount)]
  return [1, 'gap-start', page - 1, page, page + 1, 'gap-end', pageCount]
}

function range(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i)
}

export function pageBounds(page: number, pageSize: number, itemCount: number): { first: number; last: number } {
  return { first: (page - 1) * pageSize + 1, last: Math.min(page * pageSize, itemCount) }
}
