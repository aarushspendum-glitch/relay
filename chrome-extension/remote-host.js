const REMOTE_ALARM = 'relay-remote-reconnect'
const HEARTBEAT_MS = 15000

let remoteSocket = null
let remoteHeartbeat = null
let remoteSession = null

function remoteState() {
  return remoteSession
}

async function loadRemoteSession() {
  const stored = await chrome.storage.local.get(['relayRemoteHost'])
  remoteSession = stored.relayRemoteHost || null
  return remoteSession
}

async function saveRemoteSession(session) {
  remoteSession = session
  if (session) await chrome.storage.local.set({ relayRemoteHost: session })
  else await chrome.storage.local.remove('relayRemoteHost')
}

function wsUrl(serverUrl, token) {
  const url = new URL(serverUrl)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  url.pathname = '/ws/bridge'
  url.search = `role=host&token=${encodeURIComponent(token)}`
  return url.toString()
}

async function startRemoteHost(serverUrl) {
  const origin = (serverUrl || '').replace(/\/$/, '')
  if (!origin) throw new Error('Enter the Relay server URL')
  const response = await fetch(`${origin}/api/bridge/host/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ hostKind: 'chrome-extension' })
  })
  const body = await response.json()
  if (!response.ok) throw new Error(body.error || 'Could not start phone pairing')
  const session = { ...body, serverUrl: origin }
  await saveRemoteSession(session)
  connectRemoteHost()
  await chrome.alarms.create(REMOTE_ALARM, { periodInMinutes: 1 })
  return session
}

async function stopRemoteHost() {
  await saveRemoteSession(null)
  closeRemoteHost()
  await chrome.alarms.clear(REMOTE_ALARM)
}

async function refreshRemoteCode() {
  const session = remoteSession || (await loadRemoteSession())
  if (!session) throw new Error('Connect Phone is not enabled')
  const response = await fetch(`${session.serverUrl}/api/bridge/host/refresh-code`, {
    method: 'POST',
    headers: { authorization: `Bearer ${session.hostToken}` }
  })
  const body = await response.json()
  if (!response.ok) throw new Error(body.error || 'Could not refresh pairing code')
  const next = { ...session, ...body }
  await saveRemoteSession(next)
  return next
}

function closeRemoteHost() {
  if (remoteHeartbeat) clearInterval(remoteHeartbeat)
  remoteHeartbeat = null
  if (remoteSocket) {
    try {
      remoteSocket.close()
    } catch {
      // ignore
    }
  }
  remoteSocket = null
}

function connectRemoteHost() {
  const session = remoteSession
  if (!session) return
  closeRemoteHost()
  const socket = new WebSocket(wsUrl(session.serverUrl, session.hostToken))
  remoteSocket = socket
  socket.addEventListener('open', () => {
    socket.send(JSON.stringify({ type: 'heartbeat', at: Date.now(), hostKind: 'chrome-extension' }))
    remoteHeartbeat = setInterval(() => {
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: 'heartbeat', at: Date.now(), hostKind: 'chrome-extension' }))
      }
    }, HEARTBEAT_MS)
  })
  socket.addEventListener('message', (event) => {
    void onRemoteMessage(socket, String(event.data))
  })
  socket.addEventListener('close', () => {
    if (remoteSocket === socket) {
      remoteSocket = null
      setTimeout(() => {
        if (remoteSession) connectRemoteHost()
      }, 2000)
    }
  })
}

async function onRemoteMessage(socket, raw) {
  let message
  try {
    message = JSON.parse(raw)
  } catch {
    return
  }
  if (!message || message.type !== 'rpc' || !message.id || !message.method) return
  try {
    const result = await executeRemoteRpc(message.id, message.method, message.payload || {})
    socket.send(JSON.stringify({ type: 'rpc-result', id: message.id, ok: true, result }))
    if (message.method === 'sendMessage') {
      const snapshot = await executeRemoteRpc(`${message.id}-snap`, 'snapshot', {})
      socket.send(JSON.stringify({ type: 'rpc-event', event: 'snapshot', payload: snapshot }))
    }
  } catch (error) {
    socket.send(
      JSON.stringify({
        type: 'rpc-result',
        id: message.id,
        ok: false,
        error: error instanceof Error ? error.message : String(error)
      })
    )
  }
}

async function executeRemoteRpc(id, method, payload) {
  const tabId = await findRelayTab()
  if (tabId) {
    try {
      return await askRelayTab(tabId, id, method, payload)
    } catch {
      // fall through to extension-side execution
    }
  }
  return fallbackRemoteRpc(method, payload)
}

async function findRelayTab() {
  if (typeof relayTabId === 'number') {
    try {
      await chrome.tabs.get(relayTabId)
      return relayTabId
    } catch {
      relayTabId = null
    }
  }
  const stored = await chrome.storage.local.get('relayOrigin')
  const origin = stored.relayOrigin
  if (!origin) return null
  const tabs = await chrome.tabs.query({ url: `${origin}/*` })
  return tabs[0]?.id ?? null
}

function askRelayTab(tabId, id, method, payload) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Relay tab timed out')), method === 'sendMessage' ? 180000 : 20000)
    chrome.tabs.sendMessage(tabId, { type: 'relay-remote-rpc', id, method, payload }, (response) => {
      clearTimeout(timer)
      const error = chrome.runtime.lastError?.message
      if (error) {
        reject(new Error(error))
        return
      }
      if (!response?.ok) reject(new Error(response?.error || 'Relay tab request failed'))
      else resolve(response.result)
    })
  })
}

async function fallbackRemoteRpc(method, payload) {
  if (method === 'getProviderStatuses') return getStatuses()
  if (method === 'listSidebarChats') return listSidebarChats(payload.provider)
  if (method === 'snapshot') return readFallbackSnapshot()
  if (method === 'listGroups') return (await readFallbackSnapshot()).groups
  if (method === 'getGroupState') {
    const snapshot = await readFallbackSnapshot()
    const group = snapshot.groups.find((item) => item.id === payload.id) || snapshot.groups[0]
    if (!group) throw new Error('Group not found')
    return {
      group,
      members: snapshot.members.filter((item) => item.groupId === group.id),
      bindings: snapshot.bindings.filter((item) => item.groupId === group.id),
      messages: snapshot.messages.filter((item) => item.groupId === group.id),
      memory: snapshot.memory.filter((item) => item.groupId === group.id)
    }
  }
  if (method === 'createGroup') {
    const snapshot = await readFallbackSnapshot()
    const group = makeFallbackGroup(payload.name || 'New chat')
    snapshot.groups.unshift(group)
    for (const provider of ['chatgpt', 'claude', 'grok']) {
      snapshot.members.push({ groupId: group.id, provider, enabled: true })
      snapshot.bindings.push({
        groupId: group.id,
        provider,
        threadUrl: null,
        threadTitle: null,
        lastSyncedMessageId: null,
        enabled: true
      })
    }
    await writeFallbackSnapshot(snapshot)
    return group
  }
  if (method === 'getSettings') {
    return { selectorsUrl: '', maxAutoHops: 2, onboardingComplete: true, lightTheme: false }
  }
  if (method === 'sendMessage') {
    return fallbackSendMessage(payload.groupId, payload.content)
  }
  throw new Error('Open Relay in Chrome on this computer for that action')
}

async function fallbackSendMessage(groupId, content) {
  const snapshot = await readFallbackSnapshot()
  let group = snapshot.groups.find((item) => item.id === groupId)
  if (!group) {
    group = makeFallbackGroup('Relay')
    snapshot.groups.unshift(group)
    for (const provider of ['chatgpt', 'claude', 'grok']) {
      snapshot.members.push({ groupId: group.id, provider, enabled: true })
    }
  }
  snapshot.messages.push({
    id: `msg-${Date.now()}`,
    groupId: group.id,
    role: 'user',
    provider: null,
    content,
    createdAt: Date.now(),
    source: 'relay',
    externalId: null
  })
  const targets = mentionedProviders(content, group.primaryProvider || 'chatgpt')
  for (const provider of targets) {
    const pendingId = `msg-${Date.now()}-${provider}`
    snapshot.messages.push({
      id: pendingId,
      groupId: group.id,
      role: 'assistant',
      provider,
      content: '',
      createdAt: Date.now(),
      source: 'relay',
      externalId: null
    })
    await writeFallbackSnapshot(snapshot)
    try {
      const reply = await sendAndStream(provider, content, null, pendingId)
      const message = snapshot.messages.find((item) => item.id === pendingId)
      if (message) message.content = reply
    } catch (error) {
      const message = snapshot.messages.find((item) => item.id === pendingId)
      if (message) message.content = error instanceof Error ? error.message : String(error)
    }
  }
  await writeFallbackSnapshot(snapshot)
  return true
}

function mentionedProviders(text, primary) {
  const found = []
  if (/@chatgpt\b/i.test(text)) found.push('chatgpt')
  if (/@claude\b/i.test(text)) found.push('claude')
  if (/@grok\b/i.test(text)) found.push('grok')
  return found.length ? found : [primary]
}

function makeFallbackGroup(name) {
  const now = Date.now()
  return { id: `group-${now}`, name, primaryProvider: 'chatgpt', createdAt: now, updatedAt: now }
}

async function readFallbackSnapshot() {
  const stored = await chrome.storage.local.get('relayRemoteSnapshot')
  return (
    stored.relayRemoteSnapshot || {
      groups: [makeFallbackGroup('Relay')],
      members: [],
      bindings: [],
      messages: [],
      memory: [],
      settings: { selectorsUrl: '', maxAutoHops: 2, onboardingComplete: true, lightTheme: false },
      fingerprints: []
    }
  )
}

async function writeFallbackSnapshot(snapshot) {
  await chrome.storage.local.set({ relayRemoteSnapshot: snapshot })
}

async function bootRemoteHost() {
  await loadRemoteSession()
  if (remoteSession) {
    connectRemoteHost()
    await chrome.alarms.create(REMOTE_ALARM, { periodInMinutes: 1 })
  }
}

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name !== REMOTE_ALARM) return
  if (remoteSession && (!remoteSocket || remoteSocket.readyState !== WebSocket.OPEN)) connectRemoteHost()
})
