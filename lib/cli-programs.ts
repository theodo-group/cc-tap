const HEREDOC = /<<-?\s*(['"]?)(\w+)\1[\s\S]*?\n\s*\2\b/g
const SEPARATOR = /&&|\|\||\$\(|[;|&\n`(){}]/
const ASSIGNMENT = /^\w+=/
const PROGRAM_NAME = /^[a-z][a-z0-9_-]{1,39}$/

const SKIPPED_SEGMENT_STARTS = new Set(['for', 'case', 'function', 'select'])
const PREFIXES = new Set([
  'if', 'elif', 'while', 'until', 'do', 'then', 'else', '!',
  'sudo', 'env', 'time', 'nohup', 'command', 'exec', 'xargs', 'npx', 'bunx', 'pnpx',
])
const SHELL_BUILTINS = new Set([
  'cd', 'echo', 'export', 'set', 'unset', 'source', 'true', 'false', 'exit', 'return', 'local', 'read', 'wait',
  'test', 'printf', 'pwd', 'eval', 'shift', 'trap', 'alias', 'declare', 'typeset', 'break', 'continue',
  'done', 'fi', 'esac', 'in', 'case', 'print', 'type',
])

function programOf(segment: string): string | null {
  const words = segment.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0 || SKIPPED_SEGMENT_STARTS.has(words[0])) return null
  let afterPrefix = false
  for (const word of words) {
    if (ASSIGNMENT.test(word)) continue
    if (afterPrefix && word.startsWith('-')) continue
    if (PREFIXES.has(word)) { afterPrefix = true; continue }
    return PROGRAM_NAME.test(word) && !SHELL_BUILTINS.has(word) ? word : null
  }
  return null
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
 * heredoc bodies are dropped before splitting, and a program given by path (`./build.sh`) is not counted.
 */
export function cliPrograms(command: string): string[] {
  return withoutQuotesAndComments(command.replace(HEREDOC, ''))
    .split(SEPARATOR)
    .map(programOf)
    .filter((program): program is string => program !== null)
}
