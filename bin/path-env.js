const path = require('path')

const PATH_VARS = ['CLAUDE_CONFIG_DIR', 'CC_LENS_CONFIG_DIR', 'CC_LENS_TEAM_DIR']

function resolvePathEnv(env, cwd) {
  const out = { ...env }
  for (const key of PATH_VARS) if (out[key]) out[key] = path.resolve(cwd, out[key])
  return out
}

module.exports = { resolvePathEnv }
