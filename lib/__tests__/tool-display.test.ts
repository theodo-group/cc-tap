import { describe, it, expect } from 'vitest'
import { toolCallHeaderText, toolInputJson, toolResultShownText } from '@/lib/tool-display'

describe('toolCallHeaderText', () => {
  it('is the display name and the argument preview, as the badge header shows them', () => {
    expect(toolCallHeaderText({ id: 't', name: 'Bash', input: { command: 'npm test' } })).toBe('Bash npm test')
    expect(toolCallHeaderText({ id: 't', name: 'mcp__github__create_pr', input: {} })).toBe('github · create_pr')
  })

  it('keeps the first 60 characters of a command', () => {
    expect(toolCallHeaderText({ id: 't', name: 'Bash', input: { command: 'x'.repeat(80) } })).toBe(`Bash ${'x'.repeat(60)}`)
  })
})

describe('toolInputJson', () => {
  it('is the input as the badge prints it', () => {
    expect(toolInputJson({ id: 't', name: 'Bash', input: { command: 'ls' } })).toBe('{\n  "command": "ls"\n}')
  })
})

describe('toolResultShownText', () => {
  it('shows an error as it came', () => {
    expect(toolResultShownText('  boom\n', true)).toBe('  boom\n')
  })

  it('shows a plain result trimmed', () => {
    expect(toolResultShownText('\n ok \n', false)).toBe('ok')
  })

  it('shows a file result as its path and note', () => {
    expect(toolResultShownText('The file src/a.ts has been updated successfully. (2 edits)', false)).toBe('src/a.ts 2 edits')
    expect(toolResultShownText('The file src/a.ts has been written.', false)).toBe('src/a.ts')
    expect(toolResultShownText('The file src/a.ts was read successfully', false)).toBe('src/a.ts')
  })

  it('shortens a long path the way the card does', () => {
    const path = `/Users/dev/${'deep/'.repeat(25)}cart.ts`
    expect(toolResultShownText(`The file ${path} has been read.`, false)).toBe('/Users/…/cart.ts')
  })
})
