import { generate, isCurrentDemo } from '../bin/generate-sample.js'
import { claudeConfigDir } from './state-dir'

export function setupDemoData(env: NodeJS.ProcessEnv = process.env): void {
  if (!env.CC_LENS_DEMO || env.CLAUDE_CONFIG_DIR) return

  const claudeDir = claudeConfigDir(env)
  if (!claudeDir) return
  try {
    if (!isCurrentDemo(claudeDir)) {
      generate(claudeDir, { days: 90, seed: 42 })
    }
  } catch (err) {
    console.error('[cc-lens] failed to set up demo data:', err)
  }
}
