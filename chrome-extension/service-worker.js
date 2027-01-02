importScripts('origins.js')

const PROVIDERS = {
  chatgpt: {
    homeUrl: 'https://chatgpt.com/',
    origins: ['https://chatgpt.com', 'https://chat.openai.com'],
    files: ['providers/selectors.js', 'providers/common.js', 'providers/chatgpt.js']
  },
  claude: {
    homeUrl: 'https://claude.ai/new',
    origins: ['https://claude.ai'],
    files: ['providers/selectors.js', 'providers/common.js', 'providers/claude.js']
  },
  grok: {
    homeUrl: 'https://grok.com/',
    origins: ['https://grok.com'],
    files: ['providers/selectors.js', 'providers/common.js', 'providers/grok.js']
  }
}

const tabIds = { chatgpt: null, claude: null, grok: null }
let relayTabId = null
let relayOrigin = ''

chrome.runtime.onInstalled.addListener(() => {
  void chrome.storage.local.set({ relayInstalledAt: Date.now() })
  void registerApprovedOrigins()
})

chrome.runtime.onStartup.addListener(() => {
  void registerApprovedOrigins()
})

void registerApprovedOrigins()

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message, sender)
    .then((result) => sendResponse({ ok: true, result }))
    .catch((error) => sendResponse({ ok: false, error: error instanceof Error ? error.message : String(error) }))
  return true
})

async function handleMessage(message, sender) {
  if (!message || typeof message !== 'object') throw new Error('Invalid Relay message')
  if (message.type === 'relay-origin-allowed') {
    const origin = senderOrigin(sender) || message.origin || ''
    return isAllowedOrigin(origin)
  }
  if (message.type === 'relay-approve-origin') {
    assertExtensionPage(sender)
    return approveOrigin(message.origin, message.tabId)
  }
  if (message.type === 'relay-handshake') {
    await assertRelaySender(sender)
    return { connected: true, version: 1 }
  }
  if (message.type === 'relay-popup-status') {
    assertExtensionPage(sender)
    return { statuses: await getStatuses(), relayOrigin: await currentRelayOrigin() }
  }
  if (message.type === 'relay-open') {
    assertExtensionPage(sender)
    const origin = await currentRelayOrigin()
    const approved = await approvedOrigins()
    await chrome.tabs.create({ url: self.RelayOrigins.relayOpenUrl(origin, approved), active: true })
    return true
  }
  if (message.type !== 'relay-request') throw new Error('Unknown Relay message')
  await assertRelaySender(sender)
  return dispatch(message.method, message.payload || {}, message.id)
}

async function approvedOrigins() {
  const stored = await chrome.storage.local.get('allowedOrigins')
  return Array.isArray(stored.allowedOrigins) ? stored.allowedOrigins : []
}

async function isAllowedOrigin(origin) {
  return self.RelayOrigins.isAllowedRelayOrigin(origin, await approvedOrigins())
}

async function currentRelayOrigin() {
  if (relayOrigin && (await isAllowedOrigin(relayOrigin))) return relayOrigin
  const stored = await chrome.storage.local.get('relayOrigin')
  if (stored.relayOrigin && (await isAllowedOrigin(stored.relayOrigin))) return stored.relayOrigin
  return 'http://127.0.0.1:4173'
}

function senderOrigin(sender) {
  if (sender.origin) return sender.origin
  try {
    return new URL(sender.tab?.url || sender.url || '').origin
  } catch {
    return ''
  }
}

function assertExtensionPage(sender) {
  const url = sender.url || ''
  if (!url.startsWith(chrome.runtime.getURL(''))) {
    throw new Error('Relay extension page required')
  }
}

async function assertRelaySender(sender) {
  const origin = senderOrigin(sender)
  if (!(await isAllowedOrigin(origin))) throw new Error('Relay origin is not allowed')
  if (!sender.tab?.id) throw new Error('Relay tab required')
  relayTabId = sender.tab.id
  relayOrigin = origin
  await chrome.storage.local.set({ relayOrigin: origin })
}

async function approveOrigin(origin, tabId) {
  const normalized = self.RelayOrigins.normalizeOrigin(origin)
  if (!normalized) throw new Error('Invalid Relay origin')
  const granted = await chrome.permissions.contains({ origins: [`${normalized}/*`] })
  if (!granted && !self.RelayOrigins.isBuiltinRelayOrigin(normalized)) {
    throw new Error('Site permission is required')
  }
  if (tabId) {
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId },
      func: () => Boolean(window.__RELAY_APP__ || document.querySelector('meta[name="relay-app"]'))
    })
    if (!result) throw new Error('Open a Relay page before connecting this site')
  }
  const next = Array.from(new Set([...(await approvedOrigins()), normalized]))
  await chrome.storage.local.set({ allowedOrigins: next, relayOrigin: normalized })
  relayOrigin = normalized
  await registerApprovedOrigins()
  if (tabId) {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: ['origins.js', 'relay-bridge.js']
    })
  }
  return true
}

async function registerApprovedOrigins() {
  const approved = (await approvedOrigins()).filter((origin) => !self.RelayOrigins.isBuiltinRelayOrigin(origin))
  try {
    await chrome.scripting.unregisterContentScripts({ ids: ['relay-bridge-approved'] })
  } catch {
    // none registered yet
  }
  if (approved.length === 0) return
  await chrome.scripting.registerContentScripts([
    {
      id: 'relay-bridge-approved',
      matches: approved.map((origin) => `${origin}/*`),
      js: ['origins.js', 'relay-bridge.js'],
      runAt: 'document_start'
    }
  ])
}

async function dispatch(method, payload, requestId) {
  if (method === 'ping') return { ok: true, version: 1 }
  if (method === 'getStatuses') return getStatuses()
  if (method === 'showProvider') return showProvider(requireProvider(payload.provider), true)
  if (method === 'hideProvider') return hideProvider()
  if (method === 'focusProvider') return showProvider(requireProvider(payload.provider), true)
  if (method === 'listSidebarChats') return listSidebarChats(requireProvider(payload.provider))
  if (method === 'readHistory') return providerAction(requireProvider(payload.provider), 'readHistory')
  if (method === 'openThread') return openThread(requireProvider(payload.provider), payload.url, false)
  if (method === 'sendAndStream') {
    return sendAndStream(requireProvider(payload.provider), String(payload.prompt || ''), payload.threadUrl, requestId)
  }
  if (method === 'resetSession') return resetSession(requireProvider(payload.provider))
  if (method === 'getTabState') return getTabState(requireProvider(payload.provider))
  throw new Error(`Unknown Relay method ${method}`)
}

function requireProvider(provider) {
  if (!PROVIDERS[provider]) throw new Error('Unknown provider')
  return provider
}

function safeProviderUrl(provider, url) {
  if (url && self.RelayOrigins.isAllowedProviderUrl(provider, url)) return url
  if (url) throw new Error('Provider URL is not allowed')
  return PROVIDERS[provider].homeUrl
}

async function getStatuses() {
  const statuses = []
  for (const id of Object.keys(PROVIDERS)) {
    try {
      const tab = await ensureTab(id, false)
      const status = await detectAuth(id, tab.id)
      statuses.push({ id, status, url: tab.url || PROVIDERS[id].homeUrl })
    } catch {
      statuses.push({ id, status: 'unknown', url: PROVIDERS[id].homeUrl })
    }
  }
  return statuses
}

async function showProvider(provider, active) {
  const tab = await ensureTab(provider, active)
  if (active) {
    await chrome.tabs.update(tab.id, { active: true })
    if (tab.windowId) await chrome.windows.update(tab.windowId, { focused: true })
  }
  return getTabState(provider)
}

async function hideProvider() {
  return true
}

async function listSidebarChats(provider) {
  await ensureTab(provider, false)
  await openThread(provider, PROVIDERS[provider].homeUrl, false)
  return providerAction(provider, 'listSidebar')
}

async function sendAndStream(provider, prompt, threadUrl, requestId) {
  const tab = await openThread(provider, threadUrl || PROVIDERS[provider].homeUrl, false)
  const status = await detectAuth(provider, tab.id)
  if (status === 'verification_needed') {
    throw new Error(`${label(provider)} needs verification. Open the provider tab to finish the check.`)
  }
  if (status !== 'signed_in') {
    throw new Error(`${label(provider)} needs sign-in`)
  }
  await providerAction(provider, 'sendPrompt', { prompt })
  const started = Date.now()
  let last = ''
  let sawStop = false
  let quietSince = Date.now()
  while (Date.now() - started < 180_000) {
    await sleep(350)
    let snapshot
    try {
      snapshot = await providerAction(provider, 'latestAssistant')
    } catch {
      continue
    }
    if (snapshot.streaming) sawStop = true
    if (snapshot.text && snapshot.text !== last) {
      last = snapshot.text
      quietSince = Date.now()
      notifyRelay(requestId, 'chunk', { text: last, provider })
    }
    const quiet = Date.now() - quietSince > 1400
    if (last && quiet && !snapshot.streaming && (sawStop || quiet)) return last
  }
  if (last) return last
  throw new Error(`${label(provider)} timed out`)
}

async function resetSession(provider) {
  const origins = PROVIDERS[provider].origins
  for (const origin of origins) {
    const cookies = await chrome.cookies.getAll({ url: origin })
    for (const cookie of cookies) {
      const url = `${cookie.secure ? 'https' : 'http'}://${cookie.domain.replace(/^\./, '')}${cookie.path}`
      await chrome.cookies.remove({ url, name: cookie.name })
    }
  }
  const tab = await ensureTab(provider, false)
  await chrome.tabs.update(tab.id, { url: PROVIDERS[provider].homeUrl })
  return true
}

async function getTabState(provider) {
  const id = tabIds[provider]
  if (!id) return { provider, tabId: null, url: '', status: 'unknown' }
  try {
    const tab = await chrome.tabs.get(id)
    return { provider, tabId: tab.id, url: tab.url || '', status: await detectAuth(provider, tab.id) }
  } catch {
    tabIds[provider] = null
    return { provider, tabId: null, url: '', status: 'unknown' }
  }
}

async function openThread(provider, url, active) {
  const nextUrl = safeProviderUrl(provider, url || PROVIDERS[provider].homeUrl)
  const tab = await ensureTab(provider, active)
  const current = (tab.url || '').split('?')[0]
  const next = nextUrl.split('?')[0]
  if (current !== next) {
    await chrome.tabs.update(tab.id, { url: nextUrl, active })
    await waitForTab(tab.id)
  }
  return chrome.tabs.get(tab.id)
}

async function ensureTab(provider, active) {
  const existingId = tabIds[provider]
  if (existingId) {
    try {
      const tab = await chrome.tabs.get(existingId)
      if (tab.url && !self.RelayOrigins.isAllowedProviderUrl(provider, tab.url) && !tab.url.startsWith('https://')) {
        tabIds[provider] = null
      } else {
        return tab
      }
    } catch {
      tabIds[provider] = null
    }
  }
  const matches = await chrome.tabs.query({ url: PROVIDERS[provider].origins.map((origin) => `${origin}/*`) })
  const match = matches.find((tab) => tab.url && self.RelayOrigins.isAllowedProviderUrl(provider, tab.url))
  if (match?.id) {
    tabIds[provider] = match.id
    return match
  }
  const created = await chrome.tabs.create({ url: PROVIDERS[provider].homeUrl, active: Boolean(active) })
  tabIds[provider] = created.id
  await waitForTab(created.id)
  return chrome.tabs.get(created.id)
}

async function detectAuth(provider, tabId) {
  try {
    return await providerAction(provider, 'detectAuth', {}, tabId)
  } catch {
    return 'unknown'
  }
}

async function providerAction(provider, action, extra = {}, tabId) {
  const tab = tabId ? await chrome.tabs.get(tabId) : await ensureTab(provider, false)
  if (tab.url && !self.RelayOrigins.isAllowedProviderUrl(provider, tab.url) && !/login|auth|accounts\.google|challenge|captcha/i.test(tab.url)) {
    throw new Error(`${label(provider)} tab left the allowed site`)
  }
  await injectProvider(provider, tab.id)
  const response = await chrome.tabs.sendMessage(tab.id, {
    target: 'relay-provider',
    provider,
    action,
    ...extra
  })
  if (!response?.ok) throw new Error(response?.error || `${label(provider)} page is not ready`)
  return response.result
}

async function injectProvider(provider, tabId) {
  try {
    await chrome.tabs.sendMessage(tabId, { target: 'relay-provider', provider, action: 'ping' })
  } catch {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: PROVIDERS[provider].files
    })
  }
}

function waitForTab(tabId) {
  return new Promise((resolve) => {
    const started = Date.now()
    const check = async () => {
      try {
        const tab = await chrome.tabs.get(tabId)
        if (tab.status === 'complete' || Date.now() - started > 15_000) {
          resolve()
          return
        }
      } catch {
        resolve()
        return
      }
      setTimeout(check, 150)
    }
    void check()
  })
}

function notifyRelay(id, event, payload) {
  if (!relayTabId) return
  chrome.tabs.sendMessage(relayTabId, { type: 'relay-event', id, event, payload }).catch(() => undefined)
}

function label(provider) {
  if (provider === 'chatgpt') return 'ChatGPT'
  if (provider === 'claude') return 'Claude'
  return 'Grok'
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
