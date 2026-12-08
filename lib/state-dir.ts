import path from 'path'
import os from 'os'

export function devDemoRoot(): string {
  return path.join(os.tmpdir(), 'cc-lens-demo')
}

/**
 * The directory cc-tap keeps its own state in: config, pricing and context
 * overrides, team exports, the proxy's PID file, the inspector DB and payloads.
 * CC_LENS_CONFIG_DIR wins when set; the demo entry points set it to their demo
 * root, so a demo never resolves to the real ~/.cc-lens.
 */
export function stateDir(env: NodeJS.ProcessEnv = process.env): string {
  if (env.CC_LENS_CONFIG_DIR) return env.CC_LENS_CONFIG_DIR
  if (env.CC_LENS_DEMO) return devDemoRoot()
  return path.join(os.homedir(), '.cc-lens')
}

export function statePath(...segments: string[]): string {
  return path.join(stateDir(), ...segments)
}
