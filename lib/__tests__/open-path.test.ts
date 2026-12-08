import { describe, expect, it } from 'vitest'
import { openPath } from '../../bin/open-path.js'

describe('openPath (cc-tap --open)', () => {
  it('keeps a plain app path, with or without a query', () => {
    expect(openPath('/sessions/5f1c7e2a-1111-4222-8333-944455556666')).toBe('/sessions/5f1c7e2a-1111-4222-8333-944455556666')
    expect(openPath('/sessions/abc?from=2026-09-25T08%3A00&to=x')).toBe('/sessions/abc?from=2026-09-25T08%3A00&to=x')
    expect(openPath('/')).toBe('/')
  })

  it('normalizes a path into one that stays inside the app', () => {
    expect(openPath('/../etc')).toBe('/etc')
    expect(openPath('/x y')).toBe('/x%20y')
    expect(openPath('/x"; rm -rf ~')).toBe('/x%22;%20rm%20-rf%20~')
  })

  it('refuses anything that is not a path on the app', () => {
    for (const bad of ['sessions/x', 'https://evil.test', '//evil.test', '/\\evil.test', '//[', true, undefined, 42]) {
      expect(openPath(bad as never)).toBe('')
    }
  })
})
