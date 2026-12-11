import { describe, expect, it } from 'vitest'
import { findHardcodedStyles, scanRepository, TOKEN_FILE } from '../../scripts/hardcoded-styles.mjs'

const kinds = (source: string, file?: string) =>
  findHardcodedStyles(source, { file }).map(f => f.kind)

describe('findHardcodedStyles', () => {
  it('flags hex colours of every length', () => {
    expect(kinds(`fill="#34d399"`)).toEqual(['hex colour'])
    expect(kinds(`color: #fff;`)).toEqual(['hex colour'])
    expect(kinds(`stroke: '#d9770640'`)).toEqual(['hex colour'])
  })

  it('flags colour functions that carry literal values', () => {
    expect(kinds(`boxShadow: '0 0 4px rgba(0,0,0,0.4)'`)).toEqual(['colour function'])
    expect(kinds(`background: oklch(0.7 0.1 50);`)).toEqual(['colour function'])
    expect(kinds(`className="shadow-[0_0_4px_rgba(0,0,0,0.4)]"`)).toEqual(['colour function'])
  })

  it('flags Tailwind palette, white and black classes', () => {
    expect(kinds(`className="text-amber-500 dark:bg-emerald-400/20"`)).toEqual(['Tailwind palette class', 'Tailwind palette class'])
    expect(kinds(`className="bg-black/50 text-white"`)).toEqual(['Tailwind white/black class', 'Tailwind white/black class'])
  })

  it('flags named colours in colour properties', () => {
    expect(kinds(`style={{ color: 'white' }}`)).toEqual(['named colour'])
    expect(kinds(`stroke="red"`)).toEqual(['named colour'])
  })

  it('accepts tokens, token mixes and non-colour text', () => {
    expect(kinds(`className="bg-tap-good/15 text-primary border-border"`)).toEqual([])
    expect(kinds(`fill="var(--tap-series-2)"`)).toEqual([])
    expect(kinds(`background: color-mix(in srgb, var(--tap-bad) 35%, transparent);`)).toEqual([])
    expect(kinds(`rgb(var(--legacy-triplet))`)).toEqual([])
    expect(kinds(`href="#costs" // see #62`)).toEqual([])
    expect(kinds(`className="text-foreground bg-background whitespace-nowrap"`)).toEqual([])
  })

  it('allows raw values only in custom property declarations of the token file', () => {
    expect(kinds(`  --primary: #ff8a1f;`, TOKEN_FILE)).toEqual([])
    expect(kinds(`  color: #ff8a1f;`, TOKEN_FILE)).toEqual(['hex colour'])
    expect(kinds(`  --primary: #ff8a1f;`)).toEqual(['hex colour'])
  })

  it('flags radius classes outside the scale', () => {
    expect(kinds(`className="rounded border"`)).toEqual(['off-scale radius class'])
    expect(kinds(`className="rounded-lg rounded-t-2xl"`)).toEqual(['off-scale radius class', 'off-scale radius class'])
    expect(kinds(`className="rounded-[3px] hover:rounded-tl"`)).toEqual(['off-scale radius class', 'off-scale radius class'])
  })

  it('flags radius literals', () => {
    expect(kinds(`contentStyle={{ borderRadius: 4 }}`)).toEqual(['radius literal'])
    expect(kinds(`  border-radius: 6px !important;`)).toEqual(['radius literal'])
  })

  it('accepts the radius scale, radius tokens and the Wrapped story', () => {
    expect(kinds(`className="rounded-xs rounded-sm rounded-md rounded-xl rounded-full rounded-none rounded-tr-sm"`)).toEqual([])
    expect(kinds(`borderRadius: 'var(--radius-md)'`)).toEqual([])
    expect(kinds(`border-radius: 9999px; border-radius: 0;`)).toEqual([])
    expect(kinds(`const rounded = Math.round(value)`)).toEqual([])
    expect(kinds(`return rounded ? rounded.toFixed(1) : '0'`)).toEqual([])
    expect(kinds(`.wr-stage { border-radius: 28px; }`, 'components/wrapped/wrapped.css')).toEqual([])
  })
})

describe('the codebase', () => {
  it(`takes every colour and radius from the tokens in ${TOKEN_FILE}`, () => {
    const findings = scanRepository().map(f => `${f.file}:${f.line}  ${f.kind}  ${f.text}`)
    expect(findings).toEqual([])
  })
})
