const os = require('os')
const path = require('path')

function demoDirs(env) {
  const root = path.join(env.CC_LENS_CONFIG_DIR || path.join(os.homedir(), '.cc-lens'), 'demo')
  return { CLAUDE_CONFIG_DIR: path.join(root, '.claude'), CC_LENS_CONFIG_DIR: root }
}

module.exports = { demoDirs }
