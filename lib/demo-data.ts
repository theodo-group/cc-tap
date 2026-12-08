import path from 'path'
import { generate, isCurrentDemo } from '../bin/generate-sample.js'
import { devDemoRoot } from './state-dir'

export function setupDemoData(env: NodeJS.ProcessEnv = process.env): void {
  if (!env.CC_LENS_DEMO || env.CLAUDE_CONFIG_DIR) return

  const root = devDemoRoot()
  const claudeDir = path.join(root, '.claude')
  try {
    if (!isCurrentDemo(claudeDir)) {
      generate(claudeDir, { days: 90, seed: 42 })
    }
  } catch (err) {
    console.error('[cc-lens] failed to set up demo data:', err)
  }
  env.CLAUDE_CONFIG_DIR = claudeDir
  env.CC_LENS_CONFIG_DIR = root
}
