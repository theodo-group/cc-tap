const LOOPBACK = '127.0.0.1'

function resolveBindHost(args, env) {
  return (typeof args.host === 'string' && args.host) || env.CC_LENS_HOST || LOOPBACK
}

module.exports = { resolveBindHost, LOOPBACK }
