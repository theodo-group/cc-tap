import { describe, it, expect } from 'vitest'
import { foldTail, groupScratchProjects, isScratchProject } from '@/lib/fold-tail'

const row = (key: string, value: number) => ({ key, label: key, value })

describe('foldTail', () => {
  it('keeps the top rows and sums the rest into one', () => {
    const out = foldTail([row('a', 5), row('b', 50), row('c', 1), row('d', 20), row('e', 2)], 2)
    expect(out.map(r => r.label)).toEqual(['b', 'd', 'Everything else'])
    expect(out[2]).toMatchObject({ value: 8, folded: 3 })
  })

  it('does not fold a single leftover row into "everything else"', () => {
    expect(foldTail([row('a', 3), row('b', 2), row('c', 1)], 2).map(r => r.key)).toEqual(['a', 'b', 'c'])
  })

  it('drops zero rows', () => {
    expect(foldTail([row('a', 0), row('b', 1)], 3)).toEqual([row('b', 1)])
  })
})

describe('scratch projects', () => {
  it('recognises temp and Claude desktop scratch folders', () => {
    expect(isScratchProject('/private/tmp/secmeasure-justif')).toBe(true)
    expect(isScratchProject('/Users/me/Library/Application Support/Claude/scratch/x')).toBe(true)
    expect(isScratchProject('/Users/me/Dev/cc-tap')).toBe(false)
  })

  it('groups two or more scratch projects into one row', () => {
    const out = groupScratchProjects([row('/Users/me/app', 10), row('/private/tmp/a', 1), row('/private/tmp/b', 2)])
    expect(out).toEqual([row('/Users/me/app', 10), { key: '__scratch__', label: 'Scratch and temp folders', value: 3, folded: 2 }])
  })
})
