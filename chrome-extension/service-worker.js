importScripts('origin.js', 'remote-host.js')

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

void bootRemoteHost()

chrome.runtime.onInstalled.addListener(() => {
  void chrome.storage.local.set({ relayInstalledAt: Date.now() })
})

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message, sender)
    .then((result) => sendResponse({ ok: true, result }))
    .catch((error) => sendResponse({ ok: false, error: error instanceof Error ? error.message : String(error) }))
  return true
})

async function handleMessage(message, sender) {
  if (!message || typeof message !== 'object') throw new Error('Invalid Relay message')
  if (message.type === 'relay-origin-check') {
    const origin = sender.tab?.url || message.origin || ''
    return { allowed: isAllowedRelayOrigin(origin, await readAllowedOrigins()) }
  }
  if (message.type === 'relay-allow-origin') {
    const origin = await allowRelayOrigin(message.origin || '')
    relayOrigin = origin
    return { origin }
  }
  if (message.type === 'relay-handshake') {
    if (!(await senderOriginAllowed(sender))) throw new Error('Relay is not allowed on this site')
    if (sender.tab?.id) relayTabId = sender.tab.id
    const origin = normalizeOrigin(sender.tab?.url || message.origin || '')
    if (origin) {
      relayOrigin = origin
      await chrome.storage.local.set({ relayOrigin: origin })
    }
    return { connected: true, version: 1 }
  }
  if (message.type === 'relay-popup-status') {
    return { statuses: await getStatuses(), relayOrigin: relayOrigin || (await chrome.storage.local.get('relayOrigin')).relayOrigin || '' }
  }
  if (message.type === 'relay-remote-status') {
    const session = remoteState() || (await loadRemoteSession())
    return { session, connected: Boolean(session) }
  }
  if (message.type === 'relay-remote-start') {
    if (message.serverUrl) await allowRelayOrigin(message.serverUrl)
    return startRemoteHost(message.serverUrl)
  }
  if (message.type === 'relay-remote-stop') {
    await stopRemoteHost()
    return true
  }
  if (message.type === 'relay-remote-refresh') {
    return refreshRemoteCode()
  }
  if (message.type === 'relay-open') {
    const stored = await chrome.storage.local.get('relayOrigin')
    const origin = relayOrigin || stored.relayOrigin || 'http://127.0.0.1:4173'
    await allowRelayOrigin(origin)
    await chrome.tabs.create({ url: origin, active: true })
    return true
  }
  if (message.type !== 'relay-request') throw new Error('Unknown Relay message')
  if (!(await senderOriginAllowed(sender))) throw new Error('Relay is not allowed on this site')
  if (sender.tab?.id) relayTabId = sender.tab.id
  return dispatch(message.method, message.payload || {}, message.id)
}

async function dispatch(method, payload, requestId) {
  if (method === 'ping') return { ok: true, version: 1 }
  if (method === 'getStatuses') return getStatuses()
  if (method === 'showProvider') return showProvider(payload.provider, true)
  if (method === 'hideProvider') return hideProvider()
  if (method === 'focusProvider') return showProvider(payload.provider, true)
  if (method === 'listSidebarChats') return listSidebarChats(payload.provider)
  if (method === 'readHistory') return providerAction(payload.provider, 'readHistory')
  if (method === 'openThread') return openThread(payload.provider, payload.url, false)
  if (method === 'sendAndStream') return sendAndStream(payload.provider, payload.prompt, payload.threadUrl, requestId)
  if (method === 'resetSession') return resetSession(payload.provider)
  if (method === 'getTabState') return getTabState(payload.provider)
  throw new Error(`Unknown Relay method ${method}`)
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
  const tab = await ensureTab(provider, active)
  const current = (tab.url || '').split('?')[0]
  const next = (url || PROVIDERS[provider].homeUrl).split('?')[0]
  if (current !== next) {
    await chrome.tabs.update(tab.id, { url: url || PROVIDERS[provider].homeUrl, active })
    await waitForTab(tab.id)
  }
  return chrome.tabs.get(tab.id)
}

async function ensureTab(provider, active) {
  const existingId = tabIds[provider]
  if (existingId) {
    try {
      const tab = await chrome.tabs.get(existingId)
      return tab
    } catch {
      tabIds[provider] = null
    }
  }
  const matches = await chrome.tabs.query({ url: PROVIDERS[provider].origins.map((origin) => `${origin}/*`) })
  if (matches[0]?.id) {
    tabIds[provider] = matches[0].id
    return matches[0]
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
