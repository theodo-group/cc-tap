const HEREDOC_START = /<<-?\s*(['"]?)(\w+)\1/g
const SEPARATOR = /&&|\|\||\$\(|[;|&\n`(){}]/
const ASSIGNMENT = /^\w+=/
const PROGRAM_NAME = /^[a-z][a-z0-9_-]{1,39}$/

const SKIPPED_SEGMENT_STARTS = new Set(['for', 'case', 'function', 'select'])
const CONTROL_PREFIXES = new Set(['if', 'elif', 'while', 'until', 'do', 'then', 'else', '!'])
const WRAPPER_VALUE_FLAGS: Record<string, Set<string>> = {
  sudo: new Set(['-u', '-g', '-h', '-p', '-C', '-D', '-R', '-T']),
  env: new Set(['-u', '-C', '-S']),
  time: new Set(['-o', '-f']),
  nohup: new Set(),
  command: new Set(),
  exec: new Set(['-a']),
  xargs: new Set(['-n', '-P', '-L', '-I', '-d', '-E', '-s', '-a']),
  npx: new Set(['-p', '--package', '-c', '--call']),
  bunx: new Set(['-p', '--package']),
  pnpx: new Set(['-p', '--package']),
}
const SHELL_BUILTINS = new Set([
  'cd', 'echo', 'export', 'set', 'unset', 'source', 'true', 'false', 'exit', 'return', 'local', 'read', 'wait',
  'test', 'printf', 'pwd', 'eval', 'shift', 'trap', 'alias', 'declare', 'typeset', 'break', 'continue',
  'done', 'fi', 'esac', 'in', 'case', 'print', 'type',
])

function programOf(segment: string): string | null {
  const words = segment.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0 || SKIPPED_SEGMENT_STARTS.has(words[0])) return null
  let valueFlags: Set<string> | null = null
  for (let i = 0; i < words.length; i++) {
    const word = words[i]
    if (ASSIGNMENT.test(word) || CONTROL_PREFIXES.has(word)) continue
    if (valueFlags && word.startsWith('-')) {
      if (valueFlags.has(word)) i++
      continue
    }
    if (word in WRAPPER_VALUE_FLAGS) { valueFlags = WRAPPER_VALUE_FLAGS[word]; continue }
    return PROGRAM_NAME.test(word) && !SHELL_BUILTINS.has(word) ? word : null
  }
  return null
}

function heredocEnd(command: string, bodyStart: number, tag: string): number | null {
  let lineStart = command.indexOf('\n', bodyStart) + 1
  while (lineStart > 0) {
    const lineEnd = command.indexOf('\n', lineStart)
    const line = command.slice(lineStart, lineEnd === -1 ? command.length : lineEnd)
    if (line.trim() === tag) return lineEnd === -1 ? command.length : lineEnd
    lineStart = lineEnd + 1
  }
  return null
}

function withoutHeredocBodies(command: string): string {
  let bare = ''
  let from = 0
  for (const start of command.matchAll(HEREDOC_START)) {
    if (start.index < from) continue
    bare += command.slice(from, start.index)
    const end = heredocEnd(command, start.index + start[0].length, start[2])
    if (end === null) return bare
    from = end
  }
  return bare + command.slice(from)
}

function withoutQuotesAndComments(command: string): string {
  let bare = ''
  let quote: '"' | "'" | null = null
  let inComment = false
  for (let i = 0; i < command.length; i++) {
    const char = command[i]
    if (inComment) {
      if (char === '\n') { inComment = false; bare += char }
    } else if (quote) {
      if (char === '\\' && quote === '"') i++
      else if (char === quote) quote = null
    } else if (char === '\\') {
      if (command[i + 1] !== '\n') bare += ' '
      i++
    } else if (char === '"' || char === "'") {
      quote = char
      bare += ' '
    } else if (char === '#' && (i === 0 || /\s/.test(command[i - 1]))) {
      inComment = true
    } else {
      bare += char
    }
  }
  return bare
}

/**
 * The programs a Bash tool call runs, one entry per invocation. Best effort: quoted text, comments and
 * heredoc bodies are dropped before splitting, everything after an unterminated heredoc is dropped, and a
 * program given by path (`./build.sh`) is not counted.
 */
export function cliPrograms(command: string): string[] {
  return withoutQuotesAndComments(withoutHeredocBodies(command))
    .split(SEPARATOR)
    .map(programOf)
    .filter((program): program is string => program !== null)
}
