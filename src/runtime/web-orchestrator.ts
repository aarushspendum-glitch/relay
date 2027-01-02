import type { ProviderId } from '../../shared/types'
import { PROVIDER_META } from '../../shared/providers'
import { formatDeltaPrompt, nextSyncedId } from '../../electron/orchestrator/delta'
import { canAutoHop, isRelayEcho, type RelayWriteMark } from '../../electron/orchestrator/echo'
import { routeMessage } from '../../electron/orchestrator/routing'
import type { WebStore } from './web-store'
import type { ExtensionBridge } from './extension-bridge'
import type {
  StreamChunkEvent,
  StreamCompleteEvent,
  StreamErrorEvent
} from '../../shared/types'

export interface WebOrchestratorHost {
  emitChanged: (groupId: string) => void
  emitChunk: (event: StreamChunkEvent) => void
  emitComplete: (event: StreamCompleteEvent) => void
  emitError: (event: StreamErrorEvent) => void
  reveal: (provider: ProviderId) => Promise<void>
}

export class WebOrchestrator {
  private writes: RelayWriteMark[] = []
  private busy = new Set<string>()
  private hops = new Map<string, number>()

  constructor(
    private store: WebStore,
    private bridge: ExtensionBridge,
    private host: WebOrchestratorHost
  ) {}

  markWrite(provider: ProviderId, text: string): void {
    this.writes.push({ provider, text, at: Date.now() })
    this.writes = this.writes.filter((write) => Date.now() - write.at < 60_000)
  }

  async sendUserMessage(groupId: string, content: string): Promise<void> {
    const group = this.store.getGroup(groupId)
    if (!group) throw new Error('Group not found')
    this.store.addMessage({ groupId, role: 'user', content, source: 'relay' })
    this.hops.set(groupId, 0)
    this.host.emitChanged(groupId)
    await this.runRoute(groupId, content, false)
  }

  async ingestNative(groupId: string, provider: ProviderId, text: string, role: string): Promise<void> {
    if (isRelayEcho({ provider, text }, this.writes)) return
    const messages = this.store.listMessages(groupId)
    const last = messages[messages.length - 1]
    if (last && last.content.trim() === text.trim()) return
    if (role === 'user') {
      this.store.addMessage({ groupId, role: 'user', content: text, source: 'native' })
      this.host.emitChanged(groupId)
      return
    }
    this.store.addMessage({
      groupId,
      role: 'assistant',
      provider,
      content: text,
      source: 'native'
    })
    this.host.emitChanged(groupId)
    const hop = (this.hops.get(groupId) ?? 0) + 1
    this.hops.set(groupId, hop)
    const max = this.store.getSettings().maxAutoHops
    if (!canAutoHop(hop - 1, max)) return
  }

  private async runRoute(groupId: string, text: string, fromNative: boolean): Promise<void> {
    if (this.busy.has(groupId)) return
    this.busy.add(groupId)
    try {
      const group = this.store.getGroup(groupId)
      if (!group) return
      const enabled = this.store
        .listMembers(groupId)
        .filter((member) => member.enabled)
        .map((member) => member.provider)
      const targets = routeMessage({ text, primary: group.primaryProvider, enabled })
      const hopLimit = this.store.getSettings().maxAutoHops
      const hop = this.hops.get(groupId) ?? 0
      if (fromNative && !canAutoHop(hop, hopLimit + 1)) return
      for (const provider of targets) {
        await this.askProvider(groupId, provider)
      }
    } finally {
      this.busy.delete(groupId)
    }
  }

  private async askProvider(groupId: string, provider: ProviderId): Promise<void> {
    if (!this.bridge.status().connected) {
      this.host.emitError({
        groupId,
        provider,
        messageId: '',
        error: 'Install the Relay Chrome extension to get live replies'
      })
      return
    }
    const statuses = await this.bridge.request<Array<{ id: ProviderId; status: string }>>('getStatuses')
    const status = statuses.find((item) => item.id === provider)?.status
    if (status !== 'signed_in') {
      this.host.emitError({
        groupId,
        provider,
        messageId: '',
        error: `${PROVIDER_META[provider].label} needs sign-in`
      })
      await this.host.reveal(provider)
      return
    }
    const binding = this.store.getBinding(groupId, provider)
    const memory = this.store.listMemory(groupId)
    const messages = this.store.listMessages(groupId)
    const { prompt } = formatDeltaPrompt({
      target: provider,
      messages,
      lastSyncedMessageId: binding?.lastSyncedMessageId ?? null,
      memory,
      memoryUpdated: true
    })
    if (!prompt.trim()) return

    const pending = this.store.addMessage({
      groupId,
      role: 'assistant',
      provider,
      content: '',
      source: 'relay'
    })
    this.host.emitChanged(groupId)
    this.markWrite(provider, prompt)

    try {
      const reply = await this.bridge.request<string>(
        'sendAndStream',
        {
          provider,
          prompt,
          threadUrl: binding?.threadUrl || PROVIDER_META[provider].homeUrl
        },
        {
          timeoutMs: 180_000,
          onEvent: (event, payload) => {
            if (event !== 'chunk') return
            const text = typeof payload === 'object' && payload && 'text' in payload ? String((payload as { text: string }).text) : ''
            this.store.updateMessageContent(pending.id, text)
            this.host.emitChunk({ groupId, provider, messageId: pending.id, text })
          }
        }
      )
      this.store.updateMessageContent(pending.id, reply)
      this.markWrite(provider, reply)
      const tab = await this.bridge.request<{ url?: string }>('getTabState', { provider }).catch(() => ({ url: '' }))
      const all = this.store.listMessages(groupId)
      this.store.updateBinding(groupId, provider, {
        threadUrl: tab.url || binding?.threadUrl || null,
        lastSyncedMessageId: nextSyncedId(all, pending.id)
      })
      this.host.emitComplete({ groupId, provider, messageId: pending.id, text: reply })
      this.host.emitChanged(groupId)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      this.store.updateMessageContent(pending.id, `Could not get a reply from ${PROVIDER_META[provider].label}.`)
      this.host.emitError({ groupId, provider, messageId: pending.id, error: message })
      this.host.emitChanged(groupId)
    }
  }
}
