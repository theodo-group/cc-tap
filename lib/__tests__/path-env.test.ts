import { describe, expect, it } from 'vitest'
import path from 'path'
import { resolvePathEnv } from '../../bin/path-env.js'
import { demoDirs } from '../../bin/demo-dirs.js'

describe('resolvePathEnv', () => {
  const cwd = path.resolve('/work/here')

  it('anchors relative config dirs to the shell cwd, not the server cwd', () => {
    const env = resolvePathEnv({ CLAUDE_CONFIG_DIR: './claude', CC_LENS_CONFIG_DIR: 'local-data', CC_LENS_TEAM_DIR: '../team', PORT: '3000' }, cwd)
    expect(env).toEqual({
      CLAUDE_CONFIG_DIR: path.join(cwd, 'claude'),
      CC_LENS_CONFIG_DIR: path.join(cwd, 'local-data'),
      CC_LENS_TEAM_DIR: path.resolve(cwd, '../team'),
      PORT: '3000',
    })
  })

  it('leaves absolute and unset dirs alone', () => {
    const abs = path.resolve('/data/claude')
    expect(resolvePathEnv({ CLAUDE_CONFIG_DIR: abs, CC_LENS_CONFIG_DIR: '' }, cwd)).toEqual({ CLAUDE_CONFIG_DIR: abs, CC_LENS_CONFIG_DIR: '' })
  })

  it('makes the --demo dirs absolute when CC_LENS_CONFIG_DIR is relative', () => {
    const dirs = demoDirs(resolvePathEnv({ CC_LENS_CONFIG_DIR: './local-data' }, cwd))
    expect(dirs.CLAUDE_CONFIG_DIR).toBe(path.join(cwd, 'local-data', 'demo', '.claude'))
    expect(path.isAbsolute(dirs.CC_LENS_CONFIG_DIR)).toBe(true)
  })
})
