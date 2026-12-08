import { describe, expect, it } from 'vitest'
import { MASK, maskSecrets } from '@/lib/mask-secrets'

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
