import type { WebContents } from 'electron'
import type { ProviderId } from '../../shared/types'
import { PROVIDER_META } from '../../shared/providers'
import type { RelayStore } from '../db/store'
import { formatDeltaPrompt, nextSyncedId } from './delta'
import { canAutoHop, isRelayEcho, type RelayWriteMark } from './echo'
import { routeMessage } from './routing'
import type { ProviderSession } from '../main/providers'

export class Orchestrator {
  private writes: RelayWriteMark[] = []
  private busy = new Set<string>()
  private hops = new Map<string, number>()

  constructor(
    private store: RelayStore,
    private sessions: Map<ProviderId, ProviderSession>,
    private ui: () => WebContents | null,
    private reveal: (provider: ProviderId) => Promise<void>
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
    this.emitChanged(groupId)
    await this.runRoute(groupId, content, false)
  }

  async ingestNative(groupId: string, provider: ProviderId, text: string, role: string): Promise<void> {
    if (isRelayEcho({ provider, text }, this.writes)) return
    const messages = this.store.listMessages(groupId)
    const last = messages[messages.length - 1]
    if (last && last.content.trim() === text.trim()) return
    if (role === 'user') {
      this.store.addMessage({ groupId, role: 'user', content: text, source: 'native' })
      this.emitChanged(groupId)
      return
    }
    this.store.addMessage({
      groupId,
      role: 'assistant',
      provider,
      content: text,
      source: 'native'
    })
    this.emitChanged(groupId)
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
    const session = this.sessions.get(provider)
    if (!session) return
    const status = await session.detectAuth()
    if (status !== 'signed_in') {
      this.ui()?.send('chat:error', {
        groupId,
        provider,
        messageId: '',
        error: `${PROVIDER_META[provider].label} needs sign-in`
      })
      await this.reveal(provider)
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
    if (binding?.threadUrl) await session.openThread(binding.threadUrl)
    else await session.openThread(PROVIDER_META[provider].homeUrl)

    const pending = this.store.addMessage({
      groupId,
      role: 'assistant',
      provider,
      content: '',
      source: 'relay'
    })
    this.emitChanged(groupId)
    this.markWrite(provider, prompt)

    try {
      const reply = await session.sendAndStream(prompt, {
        onChunk: (chunk) => {
          this.store.updateMessageContent(pending.id, chunk)
          this.ui()?.send('chat:chunk', {
            groupId,
            provider,
            messageId: pending.id,
            text: chunk
          })
        }
      })
      this.store.updateMessageContent(pending.id, reply)
      this.markWrite(provider, reply)
      const url = session.currentUrl()
      const all = this.store.listMessages(groupId)
      this.store.updateBinding(groupId, provider, {
        threadUrl: url || binding?.threadUrl || null,
        lastSyncedMessageId: nextSyncedId(all, pending.id)
      })
      this.ui()?.send('chat:complete', {
        groupId,
        provider,
        messageId: pending.id,
        text: reply
      })
      this.emitChanged(groupId)
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      this.store.updateMessageContent(pending.id, `Could not get a reply from ${PROVIDER_META[provider].label}.`)
      this.ui()?.send('chat:error', {
        groupId,
        provider,
        messageId: pending.id,
        error: message
      })
      this.emitChanged(groupId)
    }
  }

  private emitChanged(groupId: string): void {
    this.ui()?.send('messages:changed', groupId)
  }
}
