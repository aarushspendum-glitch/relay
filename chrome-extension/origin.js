function normalizeOrigin(value) {
  try {
    const url = new URL(value)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    return url.origin
  } catch {
    return null
  }
}

function isLocalRelayOrigin(origin) {
  const normalized = normalizeOrigin(origin)
  if (!normalized) return false
  const host = new URL(normalized).hostname
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1'
}

function isAllowedRelayOrigin(origin, allowedOrigins) {
  const normalized = normalizeOrigin(origin)
  if (!normalized) return false
  if (isLocalRelayOrigin(normalized)) return true
  return (allowedOrigins || []).map((item) => normalizeOrigin(item)).includes(normalized)
}

async function readAllowedOrigins() {
  const stored = await chrome.storage.local.get(['relayAllowedOrigins', 'relayOrigin'])
  const list = Array.isArray(stored.relayAllowedOrigins) ? stored.relayAllowedOrigins : []
  if (stored.relayOrigin) list.push(stored.relayOrigin)
  return list
}

async function allowRelayOrigin(origin) {
  const normalized = normalizeOrigin(origin)
  if (!normalized) throw new Error('Enter a valid Relay website URL')
  const current = await readAllowedOrigins()
  if (!current.includes(normalized)) current.push(normalized)
  await chrome.storage.local.set({ relayAllowedOrigins: current, relayOrigin: normalized })
  return normalized
}

async function senderOriginAllowed(sender) {
  const tabUrl = sender?.tab?.url || sender?.url || ''
  const origin = normalizeOrigin(tabUrl)
  if (!origin) return false
  return isAllowedRelayOrigin(origin, await readAllowedOrigins())
}
