const basePath = process.env.CC_TAP_BASE_PATH ?? ''
export const proxyStatusPath = '/api/proxy/status'

const connection = new AbortController()
export const disconnectSignal = connection.signal

export async function apiFetch(path: string, init?: RequestInit) {
  disconnectSignal.throwIfAborted()
  const url = `${basePath}${path}`
  if (init?.method && init.method.toUpperCase() !== 'GET') return fetch(url, init)

  const signal = init?.signal ? AbortSignal.any([init.signal, disconnectSignal]) : disconnectSignal
  const response = await fetch(url, { ...init, signal })
  if (path === proxyStatusPath && response.status === 410) connection.abort()
  return response
}
