import { describe, expect, it } from 'vitest'
import { opensRow } from '../row-click'

const NO_MODIFIER = { metaKey: false, ctrlKey: false, shiftKey: false, altKey: false }

function targetInside(control: boolean): EventTarget {
  return { closest: () => (control ? {} : null) } as unknown as EventTarget
}

describe('opensRow', () => {
  it('opens the row for a plain click on a cell', () => {
    expect(opensRow({ ...NO_MODIFIER, target: targetInside(false) }, '')).toBe(true)
  })

  it('leaves a click on an inner control to that control', () => {
    expect(opensRow({ ...NO_MODIFIER, target: targetInside(true) }, '')).toBe(false)
  })

  it.each(['metaKey', 'ctrlKey', 'shiftKey', 'altKey'] as const)('ignores a click with %s held', key => {
    expect(opensRow({ ...NO_MODIFIER, [key]: true, target: targetInside(false) }, '')).toBe(false)
  })

  it('ignores the click that ends a text selection', () => {
    expect(opensRow({ ...NO_MODIFIER, target: targetInside(false) }, '$4.20')).toBe(false)
  })

  it('opens the row when the click has no target to inspect', () => {
    expect(opensRow({ ...NO_MODIFIER, target: null }, '')).toBe(true)
  })
})
