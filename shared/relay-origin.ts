export function normalizeOrigin(value: string): string | null {
  try {
    const url = new URL(value)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    return url.origin
  } catch {
    return null
  }
}

export function isLocalRelayOrigin(origin: string): boolean {
  const normalized = normalizeOrigin(origin)
  if (!normalized) return false
  const host = new URL(normalized).hostname
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1'
}

export function isAllowedRelayOrigin(origin: string, allowedOrigins: string[] = []): boolean {
  const normalized = normalizeOrigin(origin)
  if (!normalized) return false
  if (isLocalRelayOrigin(normalized)) return true
  return allowedOrigins.map((item) => normalizeOrigin(item)).includes(normalized)
}
