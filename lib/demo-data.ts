import path from 'path'
import os from 'os'
import fs from 'fs'

// The sample generator is plain CommonJS shared with the CLI's `--demo` flag.
// A static require keeps it in the server bundle's file trace.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { generate } = require('../bin/generate-sample.js') as {
  generate: (outDir: string, opts: { days: number; seed: number }) => unknown
}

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
