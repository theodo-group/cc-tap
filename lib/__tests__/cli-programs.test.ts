import { describe, it, expect } from 'vitest'
import { cliPrograms } from '@/lib/cli-programs'

describe('cliPrograms', () => {
  it('names the program of a single command', () => {
    expect(cliPrograms('git status --short')).toEqual(['git'])
  })

  it('names one program per chained or piped command', () => {
    expect(cliPrograms('npm test && gh pr list | jq .[0]; docker ps || true')).toEqual(['npm', 'gh', 'jq', 'docker'])
  })

  it('skips variable assignments, so a secret is never taken for a name', () => {
    expect(cliPrograms('TOKEN=abc123 NODE_ENV=test curl -s example.com')).toEqual(['curl'])
    expect(cliPrograms('TOKEN=abc123')).toEqual([])
  })

  it('looks through wrappers to the program they run', () => {
    expect(cliPrograms('sudo -n docker ps')).toEqual(['docker'])
    expect(cliPrograms('npx --yes vitest run')).toEqual(['vitest'])
  })

  it('skips the value of a wrapper flag that takes one', () => {
    expect(cliPrograms('sudo -u postgres psql -c "select 1"')).toEqual(['psql'])
    expect(cliPrograms('npx -p typescript tsc --noEmit')).toEqual(['tsc'])
    expect(cliPrograms('find . -name "*.log" | xargs -n 1 rm')).toEqual(['find', 'rm'])
    expect(cliPrograms('env -u NODE_OPTIONS node server.js')).toEqual(['node'])
  })

  it('leaves out shell builtins and keywords', () => {
    expect(cliPrograms('cd /tmp && echo hi; for f in a b; do rg $f; done')).toEqual(['rg'])
    expect(cliPrograms('if test -f x; then make build; fi')).toEqual(['make'])
  })

  it('ignores separators and words inside quotes', () => {
    expect(cliPrograms(`git commit -m "fix; drop && retry | later" && node -e 'a(); b()'`)).toEqual(['git', 'node'])
    expect(cliPrograms(`echo "it's fine" && ls`)).toEqual(['ls'])
  })

  it('ignores comments', () => {
    expect(cliPrograms('# clear the cache (backed up; both sides)\ngit checkout .')).toEqual(['git'])
    expect(cliPrograms("ls # don't parse this; rm")).toEqual(['ls'])
  })

  it('joins a command continued over several lines', () => {
    expect(cliPrograms('git add \\\n  README.md \\\n  docs/usage.md')).toEqual(['git'])
  })

  it('drops heredoc bodies', () => {
    expect(cliPrograms("python3 - <<'EOF'\nimport os\nprint(os.getcwd()); other()\nEOF\nwc -l out.txt")).toEqual(['python3', 'wc'])
  })

  it('keeps the commands after a heredoc and between two heredocs', () => {
    expect(cliPrograms('cat > a.txt <<EOF\nrm -rf; curl\nEOF\ngit add a.txt\ntee b.txt <<-"END"\n\tdocker\n\tEND\nls')).toEqual(['cat', 'git', 'tee', 'ls'])
  })

  it('drops everything after a heredoc that never ends', () => {
    expect(cliPrograms('git status\ncat <<EOF\npassword hunter2\ncurl example.com')).toEqual(['git', 'cat'])
  })

  it('stays fast on a long command full of unterminated heredoc starts', () => {
    const shifts = 'echo $((1 << 2))\n'.repeat(50_000)
    const blankLines = `cat <<EOF${'\n   '.repeat(50_000)}`
    expect(cliPrograms(shifts)).toEqual([])
    expect(cliPrograms(blankLines)).toEqual(['cat'])
  })

  it('reads the commands of a substitution', () => {
    expect(cliPrograms('BEFORE=$(jq -r .id file.json)')).toEqual(['jq'])
  })

  it('does not count a program given by path, or a name that is not a plain lowercase word', () => {
    expect(cliPrograms('./scripts/build.sh && /usr/bin/env && README.md && x && 2')).toEqual([])
  })

  it('returns nothing for an empty command', () => {
    expect(cliPrograms('')).toEqual([])
  })
})
