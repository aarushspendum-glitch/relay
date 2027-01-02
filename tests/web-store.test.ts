import { describe, expect, it } from 'vitest'
import { MemoryBackend, WebStore } from '../src/runtime/web-store'

async function makeStore() {
  const backend = new MemoryBackend()
  const store = new WebStore(backend)
  await store.init()
  return { store, backend }
}

describe('web storage adapter', () => {
  it('creates a default Relay group with members and bindings', async () => {
    const { store } = await makeStore()
    expect(store.listGroups()).toHaveLength(1)
    expect(store.listGroups()[0]?.name).toBe('Relay')
    const group = store.createGroup('Launch')
    expect(store.listMembers(group.id)).toHaveLength(3)
    expect(store.listBindings(group.id).map((binding) => binding.provider).sort()).toEqual([
      'chatgpt',
      'claude',
      'grok'
    ])
  })

  it('stores messages, bindings, shared memory, and settings', async () => {
    const { store } = await makeStore()
    const group = store.createGroup('Sync')
    const user = store.addMessage({ groupId: group.id, role: 'user', content: 'Ping' })
    store.updateBinding(group.id, 'claude', {
      threadUrl: 'https://claude.ai/chat/abc',
      threadTitle: 'Old Claude chat',
      lastSyncedMessageId: user.id
    })
    const memory = store.upsertMemory(group.id, 'Use metric units')
    expect(store.listMessages(group.id)[0]?.content).toBe('Ping')
    expect(store.getBinding(group.id, 'claude')?.threadUrl).toContain('claude.ai')
    expect(store.listMemory(group.id)[0]?.id).toBe(memory.id)
    store.deleteMemory(memory.id)
    expect(store.listMemory(group.id)).toHaveLength(0)
    expect(store.updateSettings({ lightTheme: true, maxAutoHops: 4 }).lightTheme).toBe(true)
    expect(store.getSettings().maxAutoHops).toBe(4)
  })

  it('persists and reloads chats from the backend', async () => {
    const backend = new MemoryBackend()
    const first = new WebStore(backend)
    await first.init()
    const group = first.createGroup('Persisted')
    first.addMessage({ groupId: group.id, role: 'user', content: 'Keep me' })
    first.updateSettings({ onboardingComplete: true, lightTheme: true })
    await backend.save(first.exportSnapshot())

    const second = new WebStore(backend)
    await second.init()
    expect(second.listGroups().some((item) => item.name === 'Persisted')).toBe(true)
    expect(second.listMessages(group.id)[0]?.content).toBe('Keep me')
    expect(second.getSettings().lightTheme).toBe(true)
    expect(second.getSettings().onboardingComplete).toBe(true)
  })

  it('replaces the local snapshot when a paired desktop syncs chats', async () => {
    const { store } = await makeStore()
    store.replaceSnapshot({
      groups: [{ id: 'g-phone', name: 'From desktop', primaryProvider: 'claude', createdAt: 1, updatedAt: 2 }],
      members: [{ groupId: 'g-phone', provider: 'claude', enabled: true }],
      bindings: [],
      messages: [
        {
          id: 'm1',
          groupId: 'g-phone',
          role: 'user',
          provider: null,
          content: 'Synced hello',
          createdAt: 3,
          source: 'relay',
          externalId: null
        }
      ],
      memory: [{ id: 'n1', groupId: 'g-phone', content: 'Pinned', pinned: true, updatedAt: 4 }],
      settings: { selectorsUrl: '', maxAutoHops: 2, onboardingComplete: true, lightTheme: true },
      fingerprints: []
    })
    expect(store.listGroups()[0]?.name).toBe('From desktop')
    expect(store.listMessages('g-phone')[0]?.content).toBe('Synced hello')
    expect(store.listMemory('g-phone')[0]?.content).toBe('Pinned')
  })

  it('deduplicates imported archive fingerprints', async () => {
    const { store } = await makeStore()
    expect(store.hasFingerprint('abc')).toBe(false)
    store.rememberFingerprint('abc', 'group-1')
    expect(store.hasFingerprint('abc')).toBe(true)
  })
})
