import path from 'path'
import os from 'os'

export function devDemoRoot(): string {
  return path.join(os.tmpdir(), 'cc-lens-demo')
}

function isDevDemo(env: NodeJS.ProcessEnv): boolean {
  return Boolean(env.CC_LENS_DEMO) && !env.CLAUDE_CONFIG_DIR
}

/**
 * The Claude Code config dir to read instead of ~/.claude, if any: CLAUDE_CONFIG_DIR,
 * or the generated demo dataset when `CC_LENS_DEMO` is set without one. Resolved on
 * every call from the launch env, because `next dev` resets `process.env` to it.
 */
export function claudeConfigDir(env: NodeJS.ProcessEnv = process.env): string | undefined {
  if (isDevDemo(env)) return path.join(devDemoRoot(), '.claude')
  return env.CLAUDE_CONFIG_DIR || undefined
}

/**
 * The directory cc-tap keeps its own state in: config, pricing and context
 * overrides, team exports, the proxy's PID file, the inspector DB and payloads.
 * The dev demo always uses its demo root; otherwise CC_LENS_CONFIG_DIR wins when
 * set, which is how `cc-tap --demo` points it at ~/.cc-lens/demo. A demo never
 * resolves to the real ~/.cc-lens.
 */
export function stateDir(env: NodeJS.ProcessEnv = process.env): string {
  if (isDevDemo(env)) return devDemoRoot()
  if (env.CC_LENS_CONFIG_DIR) return env.CC_LENS_CONFIG_DIR
  if (env.CC_LENS_DEMO) return devDemoRoot()
  return path.join(os.homedir(), '.cc-lens')
}

export function statePath(...segments: string[]): string {
  return path.join(stateDir(), ...segments)
}
