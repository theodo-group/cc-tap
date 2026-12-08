import { describe, expect, it } from 'vitest'
import { resolveBindHost } from '../../bin/bind-host.js'

describe('resolveBindHost (the address cc-tap listens on)', () => {
  it('binds to loopback by default, whatever the machine $HOSTNAME is', () => {
    expect(resolveBindHost({}, { HOSTNAME: 'my-laptop.local' })).toBe('127.0.0.1')
  })

  it('takes --host over CC_LENS_HOST', () => {
    expect(resolveBindHost({ host: '0.0.0.0' }, { CC_LENS_HOST: '192.168.1.5' })).toBe('0.0.0.0')
    expect(resolveBindHost({}, { CC_LENS_HOST: '192.168.1.5' })).toBe('192.168.1.5')
  })

  it('ignores a bare --host with no value', () => {
    expect(resolveBindHost({ host: true }, {})).toBe('127.0.0.1')
  })
})
