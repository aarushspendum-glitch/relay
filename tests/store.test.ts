import { afterEach, describe, expect, it } from 'vitest'
import { RelayStore } from '../electron/db/store'

const stores: RelayStore[] = []

function makeStore() {
  const store = new RelayStore(':memory:')
  stores.push(store)
  return store
}

afterEach(() => {
  while (stores.length) stores.pop()?.close()
})

describe('sqlite store', () => {
  it('creates groups with members and bindings', () => {
    const store = makeStore()
    const group = store.createGroup('Launch')
    expect(store.listGroups()).toHaveLength(1)
    expect(store.listMembers(group.id)).toHaveLength(3)
    expect(store.listBindings(group.id).map((binding) => binding.provider).sort()).toEqual([
      'chatgpt',
      'claude',
      'grok'
    ])
  })

  it('stores messages, bindings, and shared memory', () => {
    const store = makeStore()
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
    expect(store.getBinding(group.id, 'claude')?.lastSyncedMessageId).toBe(user.id)
    expect(store.listMemory(group.id)[0]?.id).toBe(memory.id)
    store.deleteMemory(memory.id)
    expect(store.listMemory(group.id)).toHaveLength(0)
  })

  it('updates settings and primary provider', () => {
    const store = makeStore()
    const group = store.createGroup()
    store.setPrimary(group.id, 'grok')
    store.setMemberEnabled(group.id, 'claude', false)
    const settings = store.updateSettings({ maxAutoHops: 4, selectorsUrl: 'https://example.com/selectors.json' })
    expect(store.getGroup(group.id)?.primaryProvider).toBe('grok')
    expect(store.listMembers(group.id).find((member) => member.provider === 'claude')?.enabled).toBe(false)
    expect(settings.maxAutoHops).toBe(4)
    expect(settings.lightTheme).toBe(false)
    expect(store.updateSettings({ lightTheme: true }).lightTheme).toBe(true)
  })
})
