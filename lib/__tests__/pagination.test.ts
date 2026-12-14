import { describe, expect, it } from 'vitest'
import { pageBounds, pageItems } from '../pagination'

describe('pageItems', () => {
  it('lists every page when they fit', () => {
    expect(pageItems(3, 7)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(pageItems(1, 1)).toEqual([1])
  })

  it('keeps the first and last page reachable from anywhere', () => {
    expect(pageItems(1, 44)).toEqual([1, 2, 3, 4, 5, 'gap-end', 44])
    expect(pageItems(4, 44)).toEqual([1, 2, 3, 4, 5, 'gap-end', 44])
    expect(pageItems(5, 44)).toEqual([1, 'gap-start', 4, 5, 6, 'gap-end', 44])
    expect(pageItems(40, 44)).toEqual([1, 'gap-start', 39, 40, 41, 'gap-end', 44])
    expect(pageItems(41, 44)).toEqual([1, 'gap-start', 40, 41, 42, 43, 44])
    expect(pageItems(44, 44)).toEqual([1, 'gap-start', 40, 41, 42, 43, 44])
  })

  it('always fills the same number of slots so the controls do not shift', () => {
    for (let page = 1; page <= 44; page++) expect(pageItems(page, 44)).toHaveLength(7)
  })
})

describe('pageBounds', () => {
  it('names the first and last item on the page', () => {
    expect(pageBounds(1, 25, 1090)).toEqual({ first: 1, last: 25 })
    expect(pageBounds(44, 25, 1090)).toEqual({ first: 1076, last: 1090 })
  })
})
