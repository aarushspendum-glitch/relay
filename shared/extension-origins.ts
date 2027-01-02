import type { ProviderId } from './types'

export const BUILTIN_RELAY_HOSTS = ['localhost', '127.0.0.1'] as const

export const PROVIDER_HOSTS: Record<ProviderId, string[]> = {
  chatgpt: ['chatgpt.com', 'chat.openai.com'],
  claude: ['claude.ai'],
  grok: ['grok.com']
}

export function parseOrigin(value: string): URL | null {
  try {
    const parsed = new URL(value)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    return parsed
  } catch {
    return null
  }
}

export function isBuiltinRelayOrigin(origin: string): boolean {
  const parsed = parseOrigin(origin)
  if (!parsed) return false
  return (BUILTIN_RELAY_HOSTS as readonly string[]).includes(parsed.hostname)
}

export function normalizeOrigin(value: string): string | null {
  const parsed = parseOrigin(value)
  return parsed ? parsed.origin : null
}

export function isAllowedRelayOrigin(origin: string, approved: string[] = []): boolean {
  const normalized = normalizeOrigin(origin)
  if (!normalized) return false
  if (isBuiltinRelayOrigin(normalized)) return true
  return approved.map(normalizeOrigin).includes(normalized)
}

export function isAllowedRelayOpenUrl(url: string, approved: string[] = []): boolean {
  const parsed = parseOrigin(url)
  if (!parsed) return false
  return isAllowedRelayOrigin(parsed.origin, approved)
}

export function hostMatches(hostname: string, allowed: string): boolean {
  return hostname === allowed || hostname.endsWith(`.${allowed}`)
}

export function isAllowedProviderUrl(provider: ProviderId, url: string): boolean {
  const parsed = parseOrigin(url)
  if (!parsed || parsed.protocol !== 'https:') return false
  return (PROVIDER_HOSTS[provider] || []).some((host) => hostMatches(parsed.hostname, host))
}

export function relayOpenUrl(origin: string, approved: string[] = []): string {
  if (isAllowedRelayOpenUrl(origin, approved)) {
    const parsed = parseOrigin(origin)
    return parsed ? `${parsed.origin}/` : 'http://127.0.0.1:4173/'
  }
  return 'http://127.0.0.1:4173/'
}
