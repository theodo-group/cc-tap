import { describe, expect, it } from 'vitest'
import { MASK, maskSecrets, maskSettingValue, redactTokens } from '@/lib/mask-secrets'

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

describe('redactTokens', () => {
  it('masks credentials inside permission rules and commands whose key says nothing', () => {
    expect(redactTokens(`Bash(curl -H "Authorization: Bearer abc.def-123" https://api.example.com)`))
      .toBe(`Bash(curl -H "Authorization: Bearer ${MASK}" https://api.example.com)`)
    expect(redactTokens('Bash(OPENAI_API_KEY=sk-proj-abcdefgh123 npm test)')).toBe(`Bash(OPENAI_API_KEY=${MASK} npm test)`)
    expect(redactTokens('gh auth login --with-token ghp_abcdefghijkl1234')).toBe(`gh auth login --with-token ${MASK}`)
    expect(redactTokens('mcp-server --api-key hunter2 --port 8080')).toBe(`mcp-server --api-key ${MASK} --port 8080`)
    expect(redactTokens('psql postgres://admin:s3cret@db.internal/app')).toBe(`psql postgres://admin:${MASK}@db.internal/app`)
    expect(redactTokens('fetch https://x.io/hook?token=abc123&x=1')).toBe(`fetch https://x.io/hook?token=${MASK}&x=1`)
    expect(redactTokens('export X=0123456789abcdef0123456789abcdef01')).toBe(`export X=${MASK}`)
  })

  it('leaves ordinary rules, paths and model names alone', () => {
    for (const text of [
      'Bash(npm test)',
      'Bash(git status:*)',
      'WebFetch(domain:github.com)',
      '/Users/me/.claude/hooks/notify.sh --event Stop',
      'claude-sonnet-4-5-20250929',
      'Store the OAuth refresh token per the README',
    ]) expect(redactTokens(text)).toBe(text)
  })

  it('runs on every served settings string', () => {
    expect(maskSecrets({ permissions: { allow: ['Bash(curl -H "Authorization: Bearer xyz")'] } }))
      .toEqual({ permissions: { allow: [`Bash(curl -H "Authorization: Bearer ${MASK}")`] } })
  })
})
