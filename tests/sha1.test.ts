import { createHash } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { sha1Hex } from '../shared/sha1'
import { fingerprint } from '../shared/archive'

describe('portable sha1 fingerprints', () => {
  it('matches Node SHA-1 for archive fingerprints', () => {
    const samples = ['', 'relay', 'chatgptconv-1Roadmapuser:Plan the launch\nassistant:Here is a plan']
    for (const sample of samples) {
      expect(sha1Hex(sample)).toBe(createHash('sha1').update(sample).digest('hex'))
    }
    const messages = [
      { role: 'user' as const, content: 'Plan the launch' },
      { role: 'assistant' as const, content: 'Here is a plan' }
    ]
    const node = createHash('sha1')
    node.update('chatgpt')
    node.update('conv-1')
    node.update('Roadmap')
    node.update(messages.map((message) => `${message.role}:${message.content}`).join('\n'))
    expect(fingerprint('chatgpt', 'conv-1', 'Roadmap', messages)).toBe(node.digest('hex'))
  })
})
