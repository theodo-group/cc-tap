import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')

export const SCANNED_DIRS = ['app', 'components', 'lib', 'types', 'proxy', 'bin']
export const TOKEN_FILE = 'app/globals.css'
const SOURCE_FILE = /\.(tsx?|jsx?|mjs|cjs|css)$/
const SKIPPED = /(^|\/)(__tests__|node_modules|\.next)(\/|$)/

const PALETTE = 'red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone'
const COLOR_UTILITY = 'bg|text|border|border-[trblxyse]|ring|ring-offset|fill|stroke|from|to|via|decoration|outline|shadow|inset-shadow|drop-shadow|divide|accent|caret|placeholder'
const NAMED = 'white|black|red|green|blue|yellow|orange|purple|pink|gray|grey|cyan|magenta|silver|gold|navy|teal|lime|maroon|olive'
const RADIUS_SIDE = 't|b|l|r|tl|tr|bl|br|s|e|ss|se|es|ee'
const RADIUS_STEPS = 'none|xs|sm|md|xl|full'
const OWN_RADII = /^components\/wrapped\//
const COLOR_PROPERTY = 'color|background|backgroundColor|background-color|borderColor|border-color|fill|stroke|stopColor|stop-color|floodColor|outlineColor|caretColor|accentColor|textDecorationColor|boxShadow|box-shadow'

const RULES = [
  { kind: 'hex colour', pattern: /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![0-9a-zA-Z_-])/g },
  { kind: 'colour function', pattern: /(?<![a-zA-Z-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\((?![^()]*var\()[^()]*\)/g },
  { kind: 'Tailwind palette class', pattern: new RegExp(`(?<![\\w-])(?:${COLOR_UTILITY})-(?:${PALETTE})-\\d{2,3}(?![\\w])`, 'g') },
  { kind: 'Tailwind white/black class', pattern: new RegExp(`(?<![\\w-])(?:${COLOR_UTILITY})-(?:white|black)(?![\\w-])`, 'g') },
  { kind: 'off-scale radius class', except: OWN_RADII, pattern: new RegExp(`(?<![\\w-])rounded(?:-(?:${RADIUS_SIDE}))?(?!-(?:${RADIUS_STEPS})(?![\\w-]))(?:-\\[[^\\]]*\\]|-[\\w.]+)?(?![\\w-])(?=[\\s"'\`]|$)(?!\\s*[=.,;()?:&|+])`, 'g') },
  { kind: 'radius literal', except: OWN_RADII, pattern: /(?<![\w-])(?:borderRadius\s*:\s*['"`]?|border-radius\s*:\s*)(?!var\(|9999px|inherit|0(?![\d.]))[\w.%-]+/g },
  { kind: 'named colour', pattern: new RegExp(`(?<![\\w-])(?:${COLOR_PROPERTY})\\s*[:=]\\s*\\{?\\s*['"\`]?(?:${NAMED})(?![\\w-])`, 'g') },
]

const TOKEN_DECLARATION = /^\s*--[\w-]+\s*:/

export function findHardcodedStyles(source, { file = '' } = {}) {
  const tokenFile = file === TOKEN_FILE
  const findings = []
  const lines = source.split('\n')
  lines.forEach((line, i) => {
    if (tokenFile && TOKEN_DECLARATION.test(line)) return
    for (const { kind, pattern, except } of RULES) {
      if (except?.test(file)) continue
      for (const match of line.matchAll(pattern)) {
        findings.push({ line: i + 1, kind, text: match[0] })
      }
    }
  })
  return findings
}

function walk(dir, out) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name)
    const rel = path.relative(ROOT, full)
    if (SKIPPED.test(rel)) continue
    if (statSync(full).isDirectory()) walk(full, out)
    else if (SOURCE_FILE.test(name)) out.push(rel)
  }
  return out
}

export function scanRepository() {
  const findings = []
  for (const dir of SCANNED_DIRS) {
    let files
    try { files = walk(path.join(ROOT, dir), []) } catch { continue }
    for (const file of files) {
      const source = readFileSync(path.join(ROOT, file), 'utf8')
      for (const f of findHardcodedStyles(source, { file })) findings.push({ file, ...f })
    }
  }
  return findings
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const findings = scanRepository()
  for (const f of findings) console.log(`${f.file}:${f.line}  ${f.kind}  ${f.text}`)
  console.log(findings.length === 0 ? 'No hardcoded colours or radii.' : `${findings.length} hardcoded colours or radii. Use a token from ${TOKEN_FILE}.`)
  process.exit(findings.length === 0 ? 0 : 1)
}
