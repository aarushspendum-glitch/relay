import type {
  StreamChunkEvent,
  StreamCompleteEvent,
  StreamErrorEvent,
  RelayApi
} from '../../shared/types'
import {
  HOST_HEARTBEAT_MS,
  desktopOfflineMessage,
  isRecord,
  normalizePairingCode,
  type BridgeHostKind,
  type BridgeHostRegistration,
  type BridgeMethod
} from '../../shared/bridge-protocol'
import type { RelayRemoteApi, RemoteRelayStatus } from '../../shared/web-types'
import { executeHostMethod } from './host-executor'
import { isPhoneBrowser } from './mobile'
import type { WebStore, WebStoreSnapshot } from './web-store'

const HOST_KEY = 'relay.bridge.host'
const CLIENT_KEY = 'relay.bridge.client'
const SERVER_KEY = 'relay.bridge.server'

type Listener = (status: RemoteRelayStatus) => void

interface HostSession {
  roomId: string
  hostToken: string
  pairingCode: string
  pairingUrl: string
  expiresAt: number
  serverUrl: string
}

interface ClientSession {
  roomId: string
  clientToken: string
  serverUrl: string
}

interface Pending {
  resolve: (value: unknown) => void
  reject: (error: Error) => void
  timer: ReturnType<typeof setTimeout>
}

function defaultServerUrl(): string {
  try {
    const stored = localStorage.getItem(SERVER_KEY)
    if (stored) return stored.replace(/\/$/, '')
  } catch {
    // ignore
  }
  if (typeof window !== 'undefined' && window.relay?.platform === 'web') return window.location.origin
  return 'http://127.0.0.1:8787'
}

function wsUrl(serverUrl: string, role: 'host' | 'client', token: string): string {
  const url = new URL(serverUrl)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  url.pathname = '/ws/bridge'
  url.search = `role=${role}&token=${encodeURIComponent(token)}`
  return url.toString()
}

function readJson<T>(key: string): T | null {
  try {
    const raw = localStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // ignore
  }
}

function hostKind(): BridgeHostKind {
  if (typeof window !== 'undefined' && window.relay?.platform && window.relay.platform !== 'web') return 'electron'
  return 'web'
}

export async function attachRemoteSession(options?: {
  store?: WebStore | null
  applySnapshot?: (snapshot: WebStoreSnapshot) => void
}): Promise<RelayRemoteApi> {
  const session = new RemoteSession(options?.store ?? null, options?.applySnapshot)
  await session.start()
  window.relayRemote = session.api
  return session.api
}

class RemoteSession {
  private status: RemoteRelayStatus
  private listeners = new Set<Listener>()
  private socket: WebSocket | null = null
  private heartbeat: ReturnType<typeof setInterval> | null = null
  private reconnect: ReturnType<typeof setTimeout> | null = null
  private pending = new Map<string, Pending>()
  private hostEventsBound = false
  private localApi: RelayApi
  private phone = isPhoneBrowser()
  api: RelayRemoteApi

  constructor(
    private store: WebStore | null,
    private applySnapshot?: (snapshot: WebStoreSnapshot) => void
  ) {
    this.localApi = window.relay
    this.status = {
      role: 'idle',
      paired: false,
      hosting: false,
      hostOnline: false,
      hostKind: null,
      pairingCode: null,
      pairingUrl: null,
      expiresAt: null,
      serverUrl: defaultServerUrl(),
      error: null
    }
    this.api = {
      getStatus: () => this.status,
      onStatus: (cb) => {
        this.listeners.add(cb)
        cb(this.status)
        return () => this.listeners.delete(cb)
      },
      startHost: (serverUrl) => this.startHost(serverUrl),
      stopHost: () => this.stopHost(),
      refreshPairingCode: () => this.refreshPairingCode(),
      pairWithCode: (code, serverUrl) => this.pairWithCode(code, serverUrl),
      unpair: () => this.unpair(),
      setServerUrl: (serverUrl) => this.setServerUrl(serverUrl)
    }
  }

  async start(): Promise<void> {
    this.bindPageRpcBridge()
    const params = new URLSearchParams(window.location.search)
    const pair = params.get('pair')
    if (pair) {
      try {
        await this.pairWithCode(pair)
        params.delete('pair')
        const next = `${window.location.pathname}${params.toString() ? `?${params}` : ''}${window.location.hash}`
        window.history.replaceState({}, '', next)
      } catch (error) {
        this.patch({ error: error instanceof Error ? error.message : String(error) })
      }
      return
    }
    const client = readJson<ClientSession>(CLIENT_KEY)
    if (client && (this.phone || window.relay.platform === 'web')) {
      this.status.serverUrl = client.serverUrl
      await this.connectClient(client)
      return
    }
    const host = readJson<HostSession>(HOST_KEY)
    if (host && !this.phone) {
      this.status.serverUrl = host.serverUrl
      await this.resumeHost(host)
    }
  }

  private bindPageRpcBridge(): void {
    window.addEventListener('message', (event) => {
      if (event.source !== window) return
      const data = event.data
      if (!isRecord(data) || data.source !== 'relay-extension' || data.type !== 'remote-rpc') return
      void executeHostMethod(this.localApi, String(data.method || ''), data.payload)
        .then((result) => {
          window.postMessage(
            { source: 'relay-web', type: 'remote-rpc-result', id: data.id, ok: true, result },
            window.location.origin
          )
        })
        .catch((error) => {
          window.postMessage(
            {
              source: 'relay-web',
              type: 'remote-rpc-result',
              id: data.id,
              ok: false,
              error: error instanceof Error ? error.message : String(error)
            },
            window.location.origin
          )
        })
    })
  }

  private emit(): void {
    for (const listener of this.listeners) listener(this.status)
  }

  private patch(partial: Partial<RemoteRelayStatus>): void {
    this.status = { ...this.status, ...partial }
    this.emit()
  }

  private setServerUrl(serverUrl: string): void {
    const next = serverUrl.replace(/\/$/, '')
    this.status.serverUrl = next
    try {
      localStorage.setItem(SERVER_KEY, next)
    } catch {
      // ignore
    }
    this.emit()
  }

  private async startHost(serverUrl?: string): Promise<BridgeHostRegistration> {
    if (serverUrl) this.setServerUrl(serverUrl)
    const response = await fetch(`${this.status.serverUrl}/api/bridge/host/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ hostKind: hostKind() })
    })
    const body = (await response.json()) as BridgeHostRegistration & { error?: string }
    if (!response.ok) throw new Error(body.error || 'Could not start phone pairing')
    const session: HostSession = { ...body, serverUrl: this.status.serverUrl }
    writeJson(HOST_KEY, session)
    await this.resumeHost(session)
    return body
  }

  private async resumeHost(session: HostSession): Promise<void> {
    this.patch({
      role: 'host',
      hosting: true,
      paired: this.status.paired,
      pairingCode: session.pairingCode,
      pairingUrl: session.pairingUrl,
      expiresAt: session.expiresAt,
      hostOnline: true,
      hostKind: hostKind(),
      error: null
    })
    this.openSocket('host', session.hostToken, session.serverUrl)
    this.bindHostEvents()
  }

  private async stopHost(): Promise<void> {
    this.closeSocket()
    try {
      localStorage.removeItem(HOST_KEY)
    } catch {
      // ignore
    }
    this.patch({
      role: 'idle',
      hosting: false,
      pairingCode: null,
      pairingUrl: null,
      expiresAt: null,
      hostOnline: false
    })
  }

  private async refreshPairingCode(): Promise<BridgeHostRegistration> {
    const host = readJson<HostSession>(HOST_KEY)
    if (!host) throw new Error('Connect Phone is not enabled')
    const response = await fetch(`${host.serverUrl}/api/bridge/host/refresh-code`, {
      method: 'POST',
      headers: { authorization: `Bearer ${host.hostToken}` }
    })
    const body = (await response.json()) as BridgeHostRegistration & { error?: string }
    if (!response.ok) throw new Error(body.error || 'Could not refresh pairing code')
    const next = { ...host, ...body }
    writeJson(HOST_KEY, next)
    this.patch({ pairingCode: body.pairingCode, pairingUrl: body.pairingUrl, expiresAt: body.expiresAt })
    return body
  }

  private async pairWithCode(code: string, serverUrl?: string): Promise<void> {
    if (serverUrl) this.setServerUrl(serverUrl)
    const response = await fetch(`${this.status.serverUrl}/api/bridge/pair`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: normalizePairingCode(code) })
    })
    const body = (await response.json()) as { roomId: string; clientToken: string; hostOnline: boolean; error?: string }
    if (!response.ok) throw new Error(body.error || 'Could not pair with that code')
    const session: ClientSession = {
      roomId: body.roomId,
      clientToken: body.clientToken,
      serverUrl: this.status.serverUrl
    }
    writeJson(CLIENT_KEY, session)
    await this.connectClient(session)
  }

  private async connectClient(session: ClientSession): Promise<void> {
    this.patch({
      role: 'client',
      paired: true,
      hosting: false,
      hostOnline: false,
      error: null
    })
    this.installClientApi()
    this.openSocket('client', session.clientToken, session.serverUrl)
    try {
      await this.syncFromHost()
    } catch {
      // browsing cached chats is allowed while the desktop is offline
    }
  }

  private async unpair(): Promise<void> {
    this.closeSocket()
    try {
      localStorage.removeItem(CLIENT_KEY)
    } catch {
      // ignore
    }
    window.relay = this.localApi
    this.patch({
      role: 'idle',
      paired: false,
      hostOnline: false,
      error: null
    })
  }

  private installClientApi(): void {
    const remote = this
    const local = this.localApi
    const wrapped: RelayApi = {
      ...local,
      platform: local.platform,
      listGroups: async () => {
        if (remote.status.hostOnline) {
          try {
            return (await remote.rpc('listGroups')) as Awaited<ReturnType<RelayApi['listGroups']>>
          } catch {
            return local.listGroups()
          }
        }
        return local.listGroups()
      },
      createGroup: async (name) => {
        remote.assertOnline()
        const group = (await remote.rpc('createGroup', { name })) as Awaited<ReturnType<RelayApi['createGroup']>>
        await remote.syncFromHost()
        return group
      },
      renameGroup: async (id, name) => {
        remote.assertOnline()
        await remote.rpc('renameGroup', { id, name })
        await remote.syncFromHost()
      },
      deleteGroup: async (id) => {
        remote.assertOnline()
        await remote.rpc('deleteGroup', { id })
        await remote.syncFromHost()
      },
      getGroupState: async (id) => {
        if (remote.status.hostOnline) {
          try {
            const state = (await remote.rpc('getGroupState', { id })) as Awaited<ReturnType<RelayApi['getGroupState']>>
            return state
          } catch {
            return local.getGroupState(id)
          }
        }
        return local.getGroupState(id)
      },
      setPrimary: async (groupId, provider) => {
        remote.assertOnline()
        await remote.rpc('setPrimary', { groupId, provider })
        await remote.syncFromHost()
      },
      setMemberEnabled: async (groupId, provider, enabled) => {
        remote.assertOnline()
        await remote.rpc('setMemberEnabled', { groupId, provider, enabled })
      },
      sendMessage: async (groupId, content) => {
        remote.assertOnline()
        await remote.rpc('sendMessage', { groupId, content }, 180_000)
        await remote.syncFromHost()
      },
      listMemory: async (groupId) => {
        if (remote.status.hostOnline) {
          try {
            return (await remote.rpc('listMemory', { groupId })) as Awaited<ReturnType<RelayApi['listMemory']>>
          } catch {
            return local.listMemory(groupId)
          }
        }
        return local.listMemory(groupId)
      },
      upsertMemory: async (groupId, content, id) => {
        remote.assertOnline()
        const item = (await remote.rpc('upsertMemory', { groupId, content, id })) as Awaited<
          ReturnType<RelayApi['upsertMemory']>
        >
        await remote.syncFromHost()
        return item
      },
      deleteMemory: async (id) => {
        remote.assertOnline()
        await remote.rpc('deleteMemory', { id })
        await remote.syncFromHost()
      },
      getProviderStatuses: async () => {
        if (!remote.status.hostOnline) return local.getProviderStatuses()
        try {
          return (await remote.rpc('getProviderStatuses')) as Awaited<ReturnType<RelayApi['getProviderStatuses']>>
        } catch {
          return local.getProviderStatuses()
        }
      },
      showProvider: async () => {
        throw new Error('Sign in to ChatGPT, Claude, or Grok on your paired computer')
      },
      inspectProvider: async () => {
        throw new Error('Inspect provider pages on your paired computer')
      },
      hideProvider: async () => undefined,
      reportSignInViewport: async () => undefined,
      listSidebarChats: async (provider) => {
        remote.assertOnline()
        return (await remote.rpc('listSidebarChats', { provider })) as Awaited<ReturnType<RelayApi['listSidebarChats']>>
      },
      importSidebarChat: async (provider, chat, groupId) => {
        remote.assertOnline()
        const group = (await remote.rpc('importSidebarChat', { provider, chat, groupId })) as Awaited<
          ReturnType<RelayApi['importSidebarChat']>
        >
        await remote.syncFromHost()
        return group
      },
      onChunk: (cb) => {
        const handler = (event: Event) => {
          const detail = (event as CustomEvent).detail
          if (detail?.event === 'chunk') cb(detail.payload)
        }
        window.addEventListener('relay-remote-event', handler)
        return () => window.removeEventListener('relay-remote-event', handler)
      },
      onComplete: (cb) => {
        const handler = (event: Event) => {
          const detail = (event as CustomEvent).detail
          if (detail?.event === 'complete') cb(detail.payload)
        }
        window.addEventListener('relay-remote-event', handler)
        return () => window.removeEventListener('relay-remote-event', handler)
      },
      onError: (cb) => {
        const handler = (event: Event) => {
          const detail = (event as CustomEvent).detail
          if (detail?.event === 'error') cb(detail.payload)
        }
        window.addEventListener('relay-remote-event', handler)
        return () => window.removeEventListener('relay-remote-event', handler)
      },
      onMessagesChanged: (cb) => {
        const sync = (event: Event) => {
          const detail = (event as CustomEvent).detail
          if (detail?.groupId) cb(detail.groupId)
        }
        const remote = (event: Event) => {
          const detail = (event as CustomEvent).detail
          if (detail?.event === 'messages-changed' && detail.payload?.groupId) cb(detail.payload.groupId)
          if (detail?.event === 'snapshot' && detail.payload?.groups?.[0]?.id) cb(detail.payload.groups[0].id)
        }
        window.addEventListener('relay-remote-sync', sync)
        window.addEventListener('relay-remote-event', remote)
        return () => {
          window.removeEventListener('relay-remote-sync', sync)
          window.removeEventListener('relay-remote-event', remote)
        }
      },
      onProviderStatus: (cb) => {
        const handler = (event: Event) => {
          const detail = (event as CustomEvent).detail
          if (detail?.event === 'status') cb(detail.payload)
        }
        window.addEventListener('relay-remote-event', handler)
        return () => window.removeEventListener('relay-remote-event', handler)
      },
      importArchive: () => local.importArchive(),
      getSettings: async () => {
        if (remote.status.hostOnline) {
          try {
            return (await remote.rpc('getSettings')) as Awaited<ReturnType<RelayApi['getSettings']>>
          } catch {
            return local.getSettings()
          }
        }
        return local.getSettings()
      },
      updateSettings: async (patch) => {
        const next = await local.updateSettings(patch)
        if (remote.status.hostOnline) {
          try {
            await remote.rpc('updateSettings', { patch })
          } catch {
            // keep the local theme even if the desktop is briefly unavailable
          }
        }
        return next
      },
      resetProviderSession: async () => {
        throw new Error('Reset AI sessions on your paired computer')
      }
    }
    window.relay = wrapped
  }

  private assertOnline(): void {
    if (!this.status.hostOnline) throw new Error(desktopOfflineMessage())
  }

  private async syncFromHost(): Promise<void> {
    if (!this.status.hostOnline) return
    const snapshot = (await this.rpc('snapshot')) as WebStoreSnapshot
    if (this.applySnapshot) this.applySnapshot(snapshot)
    else if (this.store) this.store.replaceSnapshot(snapshot)
    window.relay.onMessagesChanged(() => undefined)
    const groups = snapshot.groups
    if (groups[0]) {
      // notify UI listeners already bound to the original api
    }
    this.emitChanged(groups[0]?.id)
  }

  private emitChanged(groupId?: string): void {
    if (!groupId) return
    // App listens on the original relay object; re-dispatch through a custom event.
    window.dispatchEvent(new CustomEvent('relay-remote-sync', { detail: { groupId } }))
  }

  private bindHostEvents(): void {
    if (this.hostEventsBound) return
    this.hostEventsBound = true
    const api = this.localApi
    api.onChunk((event: StreamChunkEvent) => this.sendEvent('chunk', event))
    api.onComplete((event: StreamCompleteEvent) => this.sendEvent('complete', event))
    api.onError((event: StreamErrorEvent) => this.sendEvent('error', event))
    api.onMessagesChanged((groupId: string) => {
      this.sendEvent('messages-changed', { groupId })
      void this.pushSnapshot()
    })
    api.onProviderStatus((statuses) => this.sendEvent('status', statuses))
  }

  private async pushSnapshot(): Promise<void> {
    if (this.status.role !== 'host' || !this.socket) return
    try {
      const snapshot = await executeHostMethod(this.localApi, 'snapshot', {})
      this.sendEvent('snapshot', snapshot)
    } catch {
      // ignore snapshot failures
    }
  }

  private sendEvent(event: 'chunk' | 'complete' | 'error' | 'messages-changed' | 'status' | 'toast' | 'snapshot', payload: unknown): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) return
    this.socket.send(JSON.stringify({ type: 'rpc-event', event, payload }))
  }

  private rpc(method: BridgeMethod, payload?: unknown, timeoutMs = 30_000): Promise<unknown> {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      return this.httpRpc(method, payload)
    }
    const id = `rpc-${Date.now()}-${Math.random().toString(16).slice(2)}`
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error('Desktop request timed out'))
      }, timeoutMs)
      this.pending.set(id, { resolve, reject, timer })
      this.socket?.send(JSON.stringify({ type: 'rpc', id, method, payload }))
    })
  }

  private async httpRpc(method: BridgeMethod, payload?: unknown): Promise<unknown> {
    const client = readJson<ClientSession>(CLIENT_KEY)
    if (!client) throw new Error(desktopOfflineMessage())
    const response = await fetch(`${client.serverUrl}/api/bridge/rpc`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${client.clientToken}`
      },
      body: JSON.stringify({ method, payload })
    })
    const body = (await response.json()) as { result?: unknown; error?: string; ok?: boolean }
    if (!response.ok) throw new Error(body.error || desktopOfflineMessage())
    return body.result ?? body
  }

  private openSocket(role: 'host' | 'client', token: string, serverUrl: string): void {
    this.closeSocket(false)
    const socket = new WebSocket(wsUrl(serverUrl, role, token))
    this.socket = socket
    socket.addEventListener('open', () => {
      this.patch({ error: null, hostOnline: role === 'host' ? true : this.status.hostOnline })
      socket.send(JSON.stringify({ type: 'heartbeat', at: Date.now(), hostKind: hostKind() }))
      this.heartbeat = setInterval(() => {
        if (socket.readyState === WebSocket.OPEN) {
          socket.send(JSON.stringify({ type: 'heartbeat', at: Date.now(), hostKind: hostKind() }))
        }
      }, HOST_HEARTBEAT_MS)
      if (role === 'host') void this.pushSnapshot()
      if (role === 'client') void this.syncFromHost().catch(() => undefined)
    })
    socket.addEventListener('message', (event) => {
      void this.onMessage(role, String(event.data))
    })
    socket.addEventListener('close', () => {
      if (this.socket !== socket) return
      this.patch({ hostOnline: role === 'host' ? false : false })
      this.scheduleReconnect(role, token, serverUrl)
    })
    socket.addEventListener('error', () => {
      this.patch({ error: role === 'client' ? desktopOfflineMessage() : 'Could not reach the Relay bridge server' })
    })
  }

  private scheduleReconnect(role: 'host' | 'client', token: string, serverUrl: string): void {
    if (this.reconnect) return
    this.reconnect = setTimeout(() => {
      this.reconnect = null
      if (role === 'host' && this.status.hosting) this.openSocket(role, token, serverUrl)
      if (role === 'client' && this.status.paired) this.openSocket(role, token, serverUrl)
    }, 1500)
  }

  private closeSocket(clearTimers = true): void {
    if (clearTimers && this.heartbeat) clearInterval(this.heartbeat)
    if (clearTimers && this.reconnect) clearTimeout(this.reconnect)
    this.heartbeat = null
    if (clearTimers) this.reconnect = null
    const socket = this.socket
    this.socket = null
    socket?.close()
  }

  private async onMessage(role: 'host' | 'client', raw: string): Promise<void> {
    let message: unknown
    try {
      message = JSON.parse(raw)
    } catch {
      return
    }
    if (!isRecord(message) || typeof message.type !== 'string') return
    if (message.type === 'presence') {
      this.patch({
        hostOnline: Boolean(message.hostOnline),
        hostKind: (message.hostKind as RemoteRelayStatus['hostKind']) ?? this.status.hostKind,
        paired: typeof message.paired === 'boolean' ? message.paired : this.status.paired
      })
      if (role === 'client' && message.hostOnline) void this.syncFromHost().catch(() => undefined)
      return
    }
    if (role === 'host' && message.type === 'rpc' && typeof message.id === 'string' && typeof message.method === 'string') {
      try {
        const result = await executeHostMethod(this.localApi, message.method, message.payload)
        this.socket?.send(JSON.stringify({ type: 'rpc-result', id: message.id, ok: true, result }))
        if (message.method !== 'snapshot' && message.method !== 'listGroups' && message.method !== 'getGroupState') {
          void this.pushSnapshot()
        }
      } catch (error) {
        this.socket?.send(
          JSON.stringify({
            type: 'rpc-result',
            id: message.id,
            ok: false,
            error: error instanceof Error ? error.message : String(error)
          })
        )
      }
      return
    }
    if (role === 'client' && message.type === 'rpc-result' && typeof message.id === 'string') {
      const pending = this.pending.get(message.id)
      if (!pending) return
      clearTimeout(pending.timer)
      this.pending.delete(message.id)
      if (message.ok === false) pending.reject(new Error(String(message.error || 'Desktop request failed')))
      else pending.resolve(message.result)
      return
    }
    if (role === 'client' && message.type === 'rpc-event') {
      this.applyClientEvent(String(message.event || ''), message.payload)
    }
  }

  private applyClientEvent(event: string, payload: unknown): void {
    if (event === 'snapshot' && payload && typeof payload === 'object') {
      const snapshot = payload as WebStoreSnapshot
      if (this.applySnapshot) this.applySnapshot(snapshot)
      else this.store?.replaceSnapshot(snapshot)
      const groupId = snapshot.groups[0]?.id
      this.emitChanged(groupId)
      return
    }
    window.dispatchEvent(new CustomEvent('relay-remote-event', { detail: { event, payload } }))
  }
}
