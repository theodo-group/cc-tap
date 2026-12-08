import { describe, expect, it } from 'vitest'
import { MASK, maskSecrets, maskSettingValue } from '@/lib/mask-secrets'

describe('maskSecrets', () => {
  it('masks every env and headers value but keeps their keys', () => {
    const out = maskSecrets({
      env: { ANTHROPIC_API_KEY: 'sk-ant-xyz', DISABLE_TELEMETRY: '1' },
      mcpServers: { github: { command: 'gh-mcp', env: { GITHUB_PAT: 'ghp_x' }, headers: { 'X-Custom': 'abc' } } },
    })
    expect(out.env).toEqual({ ANTHROPIC_API_KEY: MASK, DISABLE_TELEMETRY: MASK })
    expect(out.mcpServers).toEqual({ github: { command: 'gh-mcp', env: { GITHUB_PAT: MASK }, headers: { 'X-Custom': MASK } } })
  })

  it('masks credential-named values anywhere and leaves the rest alone', () => {
    const out = maskSecrets({
      model: 'opus',
      permissions: { allow: ['Bash(ls)'] },
      remote: { apiToken: 'abc', nested: { password: 'p', name: 'n' } },
      includeCoAuthoredBy: false,
    })
    expect(out).toEqual({
      model: 'opus',
      permissions: { allow: ['Bash(ls)'] },
      remote: { apiToken: MASK, nested: { password: MASK, name: 'n' } },
      includeCoAuthoredBy: false,
    })
  })
})

describe('maskSettingValue', () => {
  it('masks a value under env or headers, or under a credential-named key', () => {
    expect(maskSettingValue(['env', 'DEBUG'], '1')).toBe(MASK)
    expect(maskSettingValue(['apiKeyHelper'], '/bin/key')).toBe(MASK)
    expect(maskSettingValue(['remote', 'auth', 'user'], 'me')).toBe(MASK)
  })

  it('keeps ordinary values and masks nested credentials inside them', () => {
    expect(maskSettingValue(['model'], 'opus')).toBe('opus')
    expect(maskSettingValue(['hooks', 'Stop'], [{ hooks: [{ command: 'x', token: 't' }] }]))
      .toEqual([{ hooks: [{ command: 'x', token: MASK }] }])
  })
})
