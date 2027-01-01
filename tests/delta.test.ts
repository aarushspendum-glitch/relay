import { describe, expect, it } from 'vitest'
import { formatDeltaPrompt, messagesSince, nextSyncedId } from '../electron/orchestrator/delta'
import type { Message } from '../shared/types'

function msg(partial: Partial<Message> & Pick<Message, 'id' | 'role' | 'content'>): Message {
  return {
    groupId: 'g1',
    provider: null,
    createdAt: 1,
    source: 'relay',
    externalId: null,
    ...partial
  }
}

describe('delta prompt formatting', () => {
  const messages: Message[] = [
    msg({ id: 'm1', role: 'user', content: 'Hello' }),
    msg({ id: 'm2', role: 'assistant', provider: 'chatgpt', content: 'Hi from GPT' }),
    msg({ id: 'm3', role: 'user', content: 'Now ask Claude' }),
    msg({ id: 'm4', role: 'assistant', provider: 'claude', content: 'Claude here' })
  ]

  it('returns only messages after last_synced_message_id', () => {
    expect(messagesSince(messages, 'm2').map((item) => item.id)).toEqual(['m3', 'm4'])
  })

  it('returns the full history when nothing is synced', () => {
    expect(messagesSince(messages, null)).toHaveLength(4)
  })

  it('labels turns and includes shared memory when updated', () => {
    const { prompt, included } = formatDeltaPrompt({
      target: 'claude',
      messages,
      lastSyncedMessageId: 'm2',
      memory: [{ id: 'mem1', groupId: 'g1', content: 'Ship on Friday', pinned: true, updatedAt: 1 }],
      memoryUpdated: true
    })
    expect(included.map((item) => item.id)).toEqual(['m3', 'm4'])
    expect(prompt).toContain('[Shared memory]')
    expect(prompt).toContain('Ship on Friday')
    expect(prompt).toContain('[User]')
    expect(prompt).toContain('Now ask Claude')
    expect(prompt).toContain('[Claude]')
    expect(prompt).not.toContain('Hi from GPT')
  })

  it('advances last_synced_message_id to the latest message', () => {
    expect(nextSyncedId(messages, null)).toBe('m4')
  })
})
