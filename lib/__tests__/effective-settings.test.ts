import { describe, expect, it } from 'vitest'
import { mergeSettingsLayers, settingAt, summarizeSettings } from '@/lib/effective-settings'
import type { SettingsLayer, SettingsScope } from '@/types/claude'

function layer(scope: SettingsScope, settings: Record<string, unknown>, path = `/${scope}.json`): SettingsLayer {
  return { scope, path, exists: true, settings }
}

describe('mergeSettingsLayers', () => {
  it('takes single values from the highest scope and records what they override', () => {
    const merged = mergeSettingsLayers([
      layer('user', { model: 'sonnet', theme: 'dark' }),
      layer('local', { model: 'opus' }),
      layer('project', { model: 'haiku' }),
    ])
    expect(settingAt(merged, ['model'])).toEqual({
      path: ['model'],
      value: 'opus',
      scopes: ['local'],
      overridden: [{ scope: 'project', value: 'haiku' }, { scope: 'user', value: 'sonnet' }],
    })
    expect(settingAt(merged, ['theme'])).toMatchObject({ value: 'dark', scopes: ['user'], overridden: [] })
  })

  it('merges objects key by key', () => {
    const merged = mergeSettingsLayers([
      layer('user', { env: { A: '1', B: '2' } }),
      layer('project', { env: { B: '3' } }),
    ])
    expect(settingAt(merged, ['env', 'A'])).toMatchObject({ value: '1', scopes: ['user'] })
    expect(settingAt(merged, ['env', 'B'])).toMatchObject({ value: '3', scopes: ['project'] })
  })

  it('combines lists from every scope without duplicates', () => {
    const merged = mergeSettingsLayers([
      layer('user', { permissions: { allow: ['Bash(ls)', 'Read'] } }),
      layer('managed', { permissions: { allow: ['Read', 'Bash(git status)'] } }),
    ])
    expect(settingAt(merged, ['permissions', 'allow'])).toEqual({
      path: ['permissions', 'allow'],
      value: ['Read', 'Bash(git status)', 'Bash(ls)'],
      scopes: ['managed', 'user'],
      overridden: [],
    })
  })

  it('does not report an equal value as overridden', () => {
    const merged = mergeSettingsLayers([layer('user', { model: 'opus' }), layer('project', { model: 'opus' })])
    expect(settingAt(merged, ['model'])?.overridden).toEqual([])
  })

  it('lets a later file of the same scope win', () => {
    const merged = mergeSettingsLayers([
      layer('managed', { model: 'opus' }, '/managed-settings.json'),
      layer('managed', { model: 'sonnet' }, '/managed-settings.d/10-model.json'),
    ])
    expect(settingAt(merged, ['model'])?.value).toBe('sonnet')
  })

  it('skips empty objects and lists', () => {
    expect(mergeSettingsLayers([layer('user', { hooks: {}, permissions: { deny: [] } })])).toEqual([])
  })
})

describe('summarizeSettings', () => {
  const facts = (settings: Record<string, unknown>) =>
    Object.fromEntries(summarizeSettings(mergeSettingsLayers([layer('user', settings)])).map(f => [f.id, f]))

  it('describes Claude Code defaults when nothing is set', () => {
    const f = facts({})
    expect(f.model.value).toBe('Default')
    expect(f['auto-compact'].value).toBe('On')
    expect(f.permissions.value).toBe('default')
    expect(f.hooks.value).toBe('None')
    expect(f.model.scopes).toEqual([])
  })

  it('counts hook commands, permission rules, plugins and env vars', () => {
    const f = facts({
      model: 'opus',
      autoCompactEnabled: false,
      permissions: { defaultMode: 'acceptEdits', allow: ['Read', 'Edit'], deny: ['Bash(rm:*)'] },
      hooks: {
        PreToolUse: [{ matcher: 'Bash', hooks: [{ command: 'a' }, { command: 'b' }] }],
        Stop: [{ hooks: [{ command: 'c' }] }],
      },
      enabledPlugins: { 'a@m': true, 'b@m': false },
      env: { FOO: '1' },
    })
    expect(f.model).toMatchObject({ value: 'opus', scopes: ['user'] })
    expect(f['auto-compact'].value).toBe('Off')
    expect(f.permissions).toMatchObject({ value: 'acceptEdits', detail: 'Rules: 2 allow · 0 ask · 1 deny' })
    expect(f.hooks).toMatchObject({ value: '3 commands', detail: 'On PreToolUse, Stop' })
    expect(f.plugins).toMatchObject({ value: '1 enabled', detail: '1 disabled' })
    expect(f.env).toMatchObject({ value: '1 variable', detail: 'FOO' })
  })
})
