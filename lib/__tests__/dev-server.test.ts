import { afterEach, describe, expect, it, vi } from 'vitest'
import { devServerLabel, devServerTitle, readDevServer } from '../dev-server'

describe('readDevServer', () => {
  afterEach(() => vi.unstubAllEnvs())

  it('is absent from a production build', () => {
    vi.stubEnv('NODE_ENV', 'production')
    expect(readDevServer()).toBeNull()
  })

  it('is present under next dev', () => {
    vi.stubEnv('NODE_ENV', 'development')
    expect(readDevServer()).not.toBeNull()
  })
})

describe('devServerTitle', () => {
  const title = { default: 'cc-tap', template: '%s · cc-tap' }

  it('leaves the title alone outside a dev server', () => {
    expect(devServerTitle(title, null)).toEqual(title)
  })

  it('leads with the sign and swaps the product name for the branch', () => {
    expect(devServerTitle(title, { branch: 'feat/x' })).toEqual({
      default: '🚧 cc-tap · feat/x',
      template: '🚧 %s · feat/x',
    })
  })

  it('says dev when no branch is checked out', () => {
    expect(devServerLabel({ branch: null })).toBe('dev')
    expect(devServerTitle(title, { branch: null }).template).toBe('🚧 %s · dev')
  })
})
