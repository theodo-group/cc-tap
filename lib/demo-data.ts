import path from 'path'
import os from 'os'
import fs from 'fs'
import { generate } from '../bin/generate-sample.js'

export function setupDemoData(): void {
  if (!process.env.CC_LENS_DEMO || process.env.CLAUDE_CONFIG_DIR) return

  const demoDir = path.join(os.tmpdir(), 'cc-lens-demo', '.claude')
  try {
    if (!fs.existsSync(path.join(demoDir, 'stats-cache.json'))) {
      generate(demoDir, { days: 90, seed: 42 })
    }
    process.env.CLAUDE_CONFIG_DIR = demoDir
  } catch (err) {
    console.error('[cc-lens] failed to set up demo data:', err)
  }
}
