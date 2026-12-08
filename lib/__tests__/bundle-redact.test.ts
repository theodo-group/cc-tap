import { describe, expect, it } from 'vitest'
import { ATTACHMENT, EMAIL, SECRET, createRedactor } from '@/lib/bundle-redact'

const redactor = () => createRedactor({ homeDir: '/Users/jdoe', username: 'jdoe' })

describe('bundle redaction: secrets', () => {
  it('masks credentials recognisable by their shape', () => {
    const samples = [
      'sk-ant-api03-AbCdEfGhIjKlMnOpQrStUvWxYz0123456789',
      'ghp_AbCdEfGhIjKlMnOpQrStUvWxYz0123456789',
      'github_pat_11ABCDEFG0abcdefghijkl_mnopqrstuvwxyz',
      'AKIAIOSFODNN7EXAMPLE',
      'xoxb-123456789012-abcdefghijkl',
      'sk_live_AbCdEfGhIjKlMnOp1234',
      'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U',
    ]
    for (const secret of samples) {
      const r = redactor()
      const out = r.text(`before ${secret} after`)
      expect(out, secret).toBe(`before ${SECRET} after`)
      expect(r.counts.secrets).toBe(1)
    }
  })

  it('masks a private key block whole', () => {
    const out = redactor().text('key:\n-----BEGIN RSA PRIVATE KEY-----\nMIIEow\nIBAAKC\n-----END RSA PRIVATE KEY-----\ndone')
    expect(out).toBe(`key:\n${SECRET}\ndone`)
  })

  it('masks a value assigned to a credential name, and keeps the name', () => {
    const r = redactor()
    expect(r.text('export STRAVA_CLIENT_SECRET=a1b2c3d4e5f6')).toBe(`export STRAVA_CLIENT_SECRET=${SECRET}`)
    expect(r.text('{"password": "hunter2hunter2"}')).toBe(`{"password": "${SECRET}"}`)
    expect(r.text('api_key: "k9f8e7d6c5b4"')).toBe(`api_key: "${SECRET}"`)
    expect(r.text('curl -H "Authorization: Bearer abc123def456ghi789"')).toBe(`curl -H "Authorization: Bearer ${SECRET}"`)
    expect(r.text('postgres://admin:s3cr3tpw@db.internal:5432/app')).toBe(`postgres://${SECRET}@db.internal:5432/app`)
  })

  it('masks a named credential that has no digit in it', () => {
    const r = redactor()
    expect(r.text('{"password":"correcthorsebatterystaple"}')).toBe(`{"password":"${SECRET}"}`)
    expect(r.text('API_KEY=abcdefghijklmnopqrstuvwx')).toBe(`API_KEY=${SECRET}`)
    expect(r.value({ password: 'correcthorsebatterystaple' })).toEqual({ password: SECRET })
    expect(r.counts.secrets).toBe(3)
  })

  it('leaves code that only talks about credentials', () => {
    const r = redactor()
    for (const code of [
      'const token: string = undefined',
      'max_tokens: 4096000000',
      '"input_tokens":123456789',
      'apiKey = process.env.ANTHROPIC_API_KEY_2',
      'password=${DB_PASSWORD_1}',
      'Use a Bearer authentication header',
      'password: undefined,',
      'apiKey: config.apiKey,',
      'token = session?.accessToken',
      'const secret = await getSecret(name)',
      'token: Promise<string>',
      'API_KEY=changeme-please',
    ]) expect(r.text(code)).toBe(code)
    expect(r.value({ token: 'config.auth.token', apiKey: 'undefined' })).toEqual({ token: 'config.auth.token', apiKey: 'undefined' })
    expect(r.counts.secrets).toBe(0)
  })

  it('masks a string held under a credential key', () => {
    const r = redactor()
    expect(r.value({ env: { GITHUB_TOKEN: 'abcd1234efgh', name: 'abcd1234efgh' }, usage: { input_tokens: 12 } }))
      .toEqual({ env: { GITHUB_TOKEN: SECRET, name: 'abcd1234efgh' }, usage: { input_tokens: 12 } })
  })
})

describe('bundle redaction: identity', () => {
  it('masks e-mail addresses but not look-alikes', () => {
    const r = redactor()
    expect(r.text('Author: Jane Doe <jane.doe+x@example.co.uk>')).toBe(`Author: Jane Doe <${EMAIL}>`)
    expect(r.text('git clone git@github.com:org/repo.git && npm i react@19.2.3 icon@2x.png')).toBe('git clone git@github.com:org/repo.git && npm i react@19.2.3 icon@2x.png')
    expect(r.counts.emails).toBe(1)
  })

  it('collapses home directories, on every platform', () => {
    const r = redactor()
    expect(r.text('/Users/jdoe/Dev/app/src/a.ts')).toBe('/Users/user/Dev/app/src/a.ts')
    expect(r.text('cd /home/other-dev && ls /Users/Shared')).toBe('cd /home/user && ls /Users/Shared')
    expect(r.text('C:\\Users\\JDoe\\code')).toBe('C:\\Users\\user\\code')
    expect(r.counts.home_paths).toBe(3)
  })

  it('removes the login wherever else it shows', () => {
    const r = redactor()
    expect(r.text('~/.claude/projects/-Users-jdoe-Dev-app/x.jsonl')).toBe('~/.claude/projects/-Users-user-Dev-app/x.jsonl')
    expect(r.text('-rw-r--r--  1 jdoe  staff  12 a.txt')).toBe('-rw-r--r--  1 user  staff  12 a.txt')
    expect(r.text('jdoes file')).toBe('jdoes file')
  })

  it('does not replace a login that is an ordinary word', () => {
    const r = createRedactor({ homeDir: '/home/node', username: 'node' })
    expect(r.text('run node build.js in /home/node/app')).toBe('run node build.js in /home/user/app')
  })

  it('handles a home directory outside /Users and /home', () => {
    const r = createRedactor({ homeDir: '/data/people/jdoe', username: 'jdoe' })
    expect(r.text('/data/people/jdoe/app/a.ts')).toBe('/home/user/app/a.ts')
  })
})

describe('bundle redaction: values', () => {
  it('walks a transcript line, keys included, and keeps everything else', () => {
    const r = redactor()
    const line = {
      type: 'assistant',
      cwd: '/Users/jdoe/app',
      timestamp: '2026-09-25T08:00:00.000Z',
      message: {
        usage: { input_tokens: 10, output_tokens: 5 },
        content: [
          { type: 'thinking', thinking: 'mail bob@corp.test', signature: 'AKIAIOSFODNN7EXAMPLEAKIA' },
          { type: 'tool_use', id: 'toolu_1', name: 'Read', input: { file_path: '/Users/jdoe/app/a.ts' } },
        ],
      },
      trackedFileBackups: { '/Users/jdoe/app/a.ts': { version: 1 } },
    }
    expect(r.value(line)).toEqual({
      type: 'assistant',
      cwd: '/Users/user/app',
      timestamp: '2026-09-25T08:00:00.000Z',
      message: {
        usage: { input_tokens: 10, output_tokens: 5 },
        content: [
          { type: 'thinking', thinking: `mail ${EMAIL}`, signature: 'AKIAIOSFODNN7EXAMPLEAKIA' },
          { type: 'tool_use', id: 'toolu_1', name: 'Read', input: { file_path: '/Users/user/app/a.ts' } },
        ],
      },
      trackedFileBackups: { '/Users/user/app/a.ts': { version: 1 } },
    })
  })

  it('removes images and other base64 attachments', () => {
    const r = redactor()
    const content = [
      { type: 'text', text: 'see' },
      { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'iVBORw0KGgo=' } },
    ]
    expect(r.value(content)).toEqual([{ type: 'text', text: 'see' }, { type: 'text', text: ATTACHMENT }])
    expect(r.counts.attachments).toBe(1)
  })

  it('reads a megabyte of base64 without slowing down', () => {
    const blob = 'QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVo-_'.repeat(30_000)
    const started = Date.now()
    expect(redactor().text(blob)).toBe(blob)
    expect(Date.now() - started).toBeLessThan(2000)
  })
})
