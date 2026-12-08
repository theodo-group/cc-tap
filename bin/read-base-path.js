const fs   = require('fs')
const path = require('path')

function readBasePath(standaloneDir) {
  const manifest = JSON.parse(fs.readFileSync(path.join(standaloneDir, '.next', 'routes-manifest.json'), 'utf8'))
  return manifest.basePath ?? ''
}

module.exports = { readBasePath }
