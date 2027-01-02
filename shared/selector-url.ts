const BLOCKED_HOSTS = new Set(['metadata.google.internal', 'metadata.google.com'])

export function isPrivateIp(ip: string): boolean {
  const value = ip.toLowerCase().replace(/^::ffff:/, '')
  if (value === '::1' || value === '0.0.0.0') return true
  if (value.startsWith('127.') || value.startsWith('10.') || value.startsWith('192.168.') || value.startsWith('169.254.')) {
    return true
  }
  const parts = value.split('.').map(Number)
  if (parts.length === 4 && parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true
  if (value.startsWith('fc') || value.startsWith('fd') || value.startsWith('fe80:')) return true
  return false
}

export function parseSelectorUrl(raw: string): URL {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new Error('Selector URL is invalid')
  }
  if (url.username || url.password) throw new Error('Selector URL must not include credentials')
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('Selector URL must use http or https')
  }
  const host = url.hostname.toLowerCase()
  if (BLOCKED_HOSTS.has(host)) throw new Error('Selector URL host is not allowed')
  const local = host === 'localhost' || host === '127.0.0.1' || host === '::1'
  if (url.protocol === 'http:' && !local) throw new Error('Remote selector URLs must use https')
  if (!local && isPrivateIp(host)) throw new Error('Selector URL must not target a private address')
  return url
}
