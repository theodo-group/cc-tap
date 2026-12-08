const APP_ORIGIN = 'http://cc-tap.invalid'

function openPath(value) {
  if (typeof value !== 'string' || !value.startsWith('/')) return ''
  const url = URL.parse(value, APP_ORIGIN)
  return url?.origin === APP_ORIGIN ? `${url.pathname}${url.search}` : ''
}

module.exports = { openPath }
