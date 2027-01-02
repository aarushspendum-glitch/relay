import { PROVIDERS, type ProviderId, type ProviderStatus, type RelayApi, type SidebarChat } from '../../shared/types'
import { PROVIDER_META } from '../../shared/providers'
import { parseArchiveZip } from '../../shared/archive'
import type { RelayWebApi, ExtensionConnectionStatus } from '../../shared/web-types'
import { IndexedDbBackend, WebStore } from './web-store'
import { ExtensionBridge, WindowTransport } from './extension-bridge'
import { WebOrchestrator } from './web-orchestrator'

type Listener<T> = (payload: T) => void

function emitter<T>() {
  const listeners = new Set<Listener<T>>()
  return {
    emit(payload: T) {
      for (const listener of listeners) listener(payload)
    },
    on(cb: Listener<T>) {
      listeners.add(cb)
      return () => listeners.delete(cb)
    }
  }
}

function pickZipFile(): Promise<ArrayBuffer | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.zip,application/zip'
    input.style.display = 'none'
    const finish = (value: ArrayBuffer | null) => {
      input.remove()
      resolve(value)
    }
    input.addEventListener('change', () => {
      const file = input.files?.[0]
      if (!file) {
        finish(null)
        return
      }
      void file.arrayBuffer().then(finish).catch(() => finish(null))
    })
    input.addEventListener('cancel', () => finish(null))
    document.body.appendChild(input)
    input.click()
  })
}

export async function createWebRuntime(): Promise<{ api: RelayApi; web: RelayWebApi; store: WebStore }> {
  const store = new WebStore(new IndexedDbBackend())
  await store.init()
  const bridge = new ExtensionBridge(new WindowTransport())
  bridge.start()

  const statusBus = emitter<ProviderStatus[]>()
  const chunkBus = emitter<Parameters<RelayApi['onChunk']>[0] extends (event: infer E) => void ? E : never>()
  const completeBus = emitter<Parameters<RelayApi['onComplete']>[0] extends (event: infer E) => void ? E : never>()
  const errorBus = emitter<Parameters<RelayApi['onError']>[0] extends (event: infer E) => void ? E : never>()
  const changedBus = emitter<string>()
  const inspectBus = emitter<{ provider: ProviderId | null; mode: 'signin' | 'inspect' | null }>()
  const toastBus = emitter<{ message: string }>()
  const extensionBus = emitter<ExtensionConnectionStatus>()

  let inspecting: ProviderId | null = null
  let viewMode: 'signin' | 'inspect' | null = null
  let signInWatch: ReturnType<typeof setInterval> | null = null

  const fallbackStatuses = (): ProviderStatus[] =>
    PROVIDERS.map((id) => ({ id, status: 'unknown' as const, url: PROVIDER_META[id].homeUrl }))

  async function readStatuses(): Promise<ProviderStatus[]> {
    if (!bridge.status().connected) return fallbackStatuses()
    try {
      return await bridge.request<ProviderStatus[]>('getStatuses')
    } catch {
      return fallbackStatuses()
    }
  }

  async function broadcastStatus(): Promise<void> {
    statusBus.emit(await readStatuses())
  }

  function stopSignInWatch(): void {
    if (!signInWatch) return
    clearInterval(signInWatch)
    signInWatch = null
  }

  function startSignInWatch(): void {
    stopSignInWatch()
    signInWatch = setInterval(() => {
      void maybeFinishSignIn()
    }, 1500)
  }

  async function maybeFinishSignIn(): Promise<void> {
    if (!inspecting || viewMode !== 'signin') return
    const statuses = await readStatuses()
    const current = statuses.find((item) => item.id === inspecting)
    if (current?.status !== 'signed_in') return
    const provider = inspecting
    hideProvider()
    toastBus.emit({ message: `${PROVIDER_META[provider].label} is connected` })
    statusBus.emit(statuses)
  }

  function hideProvider(): void {
    inspecting = null
    viewMode = null
    stopSignInWatch()
    inspectBus.emit({ provider: null, mode: null })
    if (bridge.status().connected) void bridge.request('hideProvider').catch(() => undefined)
  }

  async function showProvider(provider: ProviderId, mode: 'signin' | 'inspect'): Promise<void> {
    inspecting = provider
    viewMode = mode
    inspectBus.emit({ provider, mode })
    if (!bridge.status().connected) {
      toastBus.emit({ message: 'Install the Relay Chrome extension to sign in to your AIs' })
      return
    }
    await bridge.request('showProvider', { provider, mode, active: true })
    if (mode === 'signin') startSignInWatch()
    await maybeFinishSignIn()
  }

  const orchestrator = new WebOrchestrator(store, bridge, {
    emitChanged: (groupId) => changedBus.emit(groupId),
    emitChunk: (event) => chunkBus.emit(event),
    emitComplete: (event) => completeBus.emit(event),
    emitError: (event) => errorBus.emit(event),
    reveal: (provider) => showProvider(provider, 'signin')
  })

  bridge.onStatus((status) => {
    extensionBus.emit(status)
    void broadcastStatus()
  })

  void bridge.handshake().then(() => broadcastStatus())
  setInterval(() => {
    void bridge.handshake(2, 120).then(() => broadcastStatus())
  }, 4000)

  const api: RelayApi = {
    platform: 'web',
    listGroups: async () => store.listGroups(),
    createGroup: async (name) => store.createGroup(name || 'New group'),
    renameGroup: async (id, name) => store.renameGroup(id, name),
    deleteGroup: async (id) => store.deleteGroup(id),
    getGroupState: async (id) => {
      const group = store.getGroup(id)
      if (!group) throw new Error('Group not found')
      return {
        group,
        members: store.listMembers(id),
        bindings: store.listBindings(id),
        messages: store.listMessages(id),
        memory: store.listMemory(id)
      }
    },
    setPrimary: async (groupId, provider) => store.setPrimary(groupId, provider),
    setMemberEnabled: async (groupId, provider, enabled) => store.setMemberEnabled(groupId, provider, enabled),
    sendMessage: async (groupId, content) => orchestrator.sendUserMessage(groupId, content),
    listMemory: async (groupId) => store.listMemory(groupId),
    upsertMemory: async (groupId, content, id) => store.upsertMemory(groupId, content, id),
    deleteMemory: async (id) => store.deleteMemory(id),
    getProviderStatuses: async () => readStatuses(),
    showProvider: async (provider) => showProvider(provider, 'signin'),
    inspectProvider: async (provider) => showProvider(provider, 'inspect'),
    hideProvider: async () => hideProvider(),
    reportSignInViewport: async () => undefined,
    listSidebarChats: async (provider) => {
      if (!bridge.status().connected) return []
      try {
        return await bridge.request<SidebarChat[]>('listSidebarChats', { provider })
      } catch {
        return []
      }
    },
    importSidebarChat: async (provider, chat, groupId) => {
      if (!bridge.status().connected) throw new Error('Relay Chrome extension is not connected')
      await bridge.request('openThread', { provider, url: chat.url })
      const history = await bridge.request<Array<{ role: 'user' | 'assistant'; content: string }>>('readHistory', {
        provider
      })
      const group = groupId ? store.getGroup(groupId) : store.createGroup(chat.title)
      if (!group) throw new Error('Group not found')
      store.renameGroup(group.id, chat.title || group.name)
      store.updateBinding(group.id, provider, { threadUrl: chat.url, threadTitle: chat.title })
      for (const turn of history) {
        store.addMessage({
          groupId: group.id,
          role: turn.role,
          provider: turn.role === 'assistant' ? provider : null,
          content: turn.content,
          source: 'import'
        })
      }
      const messages = store.listMessages(group.id)
      if (messages.length) {
        store.updateBinding(group.id, provider, { lastSyncedMessageId: messages[messages.length - 1].id })
      }
      return store.getGroup(group.id)!
    },
    importArchive: async () => {
      const buffer = await pickZipFile()
      if (!buffer) return { imported: 0, skipped: 0 }
      const conversations = await parseArchiveZip(buffer)
      let imported = 0
      let skipped = 0
      for (const conversation of conversations) {
        if (store.hasFingerprint(conversation.fingerprint)) {
          skipped += 1
          continue
        }
        const group = store.createGroup(conversation.title)
        for (const turn of conversation.messages) {
          store.addMessage({
            groupId: group.id,
            role: turn.role,
            provider: turn.role === 'assistant' ? conversation.provider : null,
            content: turn.content,
            source: 'import'
          })
        }
        store.rememberFingerprint(conversation.fingerprint, group.id)
        imported += 1
      }
      return { imported, skipped }
    },
    getSettings: async () => store.getSettings(),
    updateSettings: async (patch) => store.updateSettings(patch),
    resetProviderSession: async (provider) => {
      if (bridge.status().connected) {
        await bridge.request('resetSession', { provider }).catch(() => undefined)
      }
      await broadcastStatus()
    },
    onProviderStatus: (cb) => statusBus.on(cb),
    onChunk: (cb) => chunkBus.on(cb),
    onComplete: (cb) => completeBus.on(cb),
    onError: (cb) => errorBus.on(cb),
    onMessagesChanged: (cb) => changedBus.on(cb),
    onInspecting: (cb) => inspectBus.on(cb),
    onToast: (cb) => toastBus.on(cb)
  }

  const web: RelayWebApi = {
    isWeb: true,
    extensionDownloadUrl: '/relay-chrome-extension.zip',
    getExtensionStatus: async () => bridge.status(),
    refreshExtensionStatus: async () => bridge.handshake(),
    onExtensionStatus: (cb) => {
      const off = extensionBus.on(cb)
      cb(bridge.status())
      return off
    },
    focusProviderTab: async (provider) => {
      if (!bridge.status().connected) throw new Error('Relay Chrome extension is not connected')
      await bridge.request('focusProvider', { provider })
    }
  }

  return { api, web, store }
}
