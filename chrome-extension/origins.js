(() => {
  const BUILTIN_RELAY_HOSTS = ['localhost', '127.0.0.1']
  const PROVIDER_HOSTS = {
    chatgpt: ['chatgpt.com', 'chat.openai.com'],
    claude: ['claude.ai'],
    grok: ['grok.com']
  }

  function parseOrigin(value) {
    try {
      const parsed = new URL(value)
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
      return parsed
    } catch {
      return null
    }
  }

  function normalizeOrigin(value) {
    const parsed = parseOrigin(value)
    return parsed ? parsed.origin : null
  }

  function isBuiltinRelayOrigin(origin) {
    const parsed = parseOrigin(origin)
    return Boolean(parsed && BUILTIN_RELAY_HOSTS.includes(parsed.hostname))
  }

  function isAllowedRelayOrigin(origin, approved) {
    const normalized = normalizeOrigin(origin)
    if (!normalized) return false
    if (isBuiltinRelayOrigin(normalized)) return true
    return (approved || []).map(normalizeOrigin).includes(normalized)
  }

  function isAllowedRelayOpenUrl(url, approved) {
    const parsed = parseOrigin(url)
    return Boolean(parsed && isAllowedRelayOrigin(parsed.origin, approved))
  }

  function hostMatches(hostname, allowed) {
    return hostname === allowed || hostname.endsWith('.' + allowed)
  }

  function isAllowedProviderUrl(provider, url) {
    const parsed = parseOrigin(url)
    if (!parsed || parsed.protocol !== 'https:') return false
    return (PROVIDER_HOSTS[provider] || []).some((host) => hostMatches(parsed.hostname, host))
  }

  function relayOpenUrl(origin, approved) {
    if (isAllowedRelayOpenUrl(origin, approved)) {
      const parsed = parseOrigin(origin)
      return parsed ? parsed.origin + '/' : 'http://127.0.0.1:4173/'
    }
    return 'http://127.0.0.1:4173/'
  }

  self.RelayOrigins = {
    parseOrigin,
    normalizeOrigin,
    isBuiltinRelayOrigin,
    isAllowedRelayOrigin,
    isAllowedRelayOpenUrl,
    isAllowedProviderUrl,
    relayOpenUrl
  }
})()
