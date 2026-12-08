const OPEN_PATH = /^\/[A-Za-z0-9/_\-.~]*(\?[A-Za-z0-9_\-.~=&%]*)?$/

function openPath(value) {
  return typeof value === 'string' && OPEN_PATH.test(value) && !value.startsWith('//') && !value.includes('..') ? value : ''
}

module.exports = { openPath }
