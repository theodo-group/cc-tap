import { describe, expect, it } from 'vitest'
import { homeRelativePath, parentDirectory } from '@/lib/display-path'

describe('homeRelativePath', () => {
  it('replaces the home folder, which holds the user name, with ~', () => {
    expect(homeRelativePath('/Users/someone/Dev/app')).toBe('~/Dev/app')
    expect(homeRelativePath('/home/someone/app')).toBe('~/app')
    expect(homeRelativePath('C:\\Users\\someone\\app')).toBe('~\\app')
    expect(homeRelativePath('/Users/someone')).toBe('~')
  })

  it('leaves other paths and look-alike prefixes untouched', () => {
    expect(homeRelativePath('/opt/app')).toBe('/opt/app')
    expect(homeRelativePath('/Users')).toBe('/Users')
  })
})

describe('parentDirectory', () => {
  it('drops the last segment, which the project name already shows', () => {
    expect(parentDirectory('~/Dev/Theodo/cc-tap')).toBe('~/Dev/Theodo')
    expect(parentDirectory('cc-tap')).toBe('cc-tap')
  })
})
