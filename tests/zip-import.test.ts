import { describe, expect, it } from 'vitest'
import JSZip from 'jszip'
import {
  dedupeConversations,
  parseArchiveZip,
  parseChatGPTConversations,
  parseClaudeConversations
} from '../electron/import/zip'

const chatgptExport = [
  {
    id: 'conv-1',
    title: 'Roadmap',
    mapping: {
      a: { parent: null, message: null },
      b: {
        parent: 'a',
        message: { author: { role: 'user' }, content: { parts: ['Plan the launch'] } }
      },
      c: {
        parent: 'b',
        message: { author: { role: 'assistant' }, content: { parts: ['Here is a plan'] } }
      }
    }
  }
]

const claudeExport = [
  {
    uuid: 'claude-1',
    name: 'Essay',
    chat_messages: [
      { sender: 'human', text: 'Edit this paragraph' },
      { sender: 'assistant', text: 'Revised paragraph' }
    ]
  }
]

describe('archive zip import', () => {
  it('parses ChatGPT conversations.json mapping trees', () => {
    const parsed = parseChatGPTConversations(chatgptExport)
    expect(parsed).toHaveLength(1)
    expect(parsed[0]?.messages.map((message) => message.content)).toEqual(['Plan the launch', 'Here is a plan'])
  })

  it('parses Claude chat_messages exports', () => {
    const parsed = parseClaudeConversations(claudeExport)
    expect(parsed[0]?.provider).toBe('claude')
    expect(parsed[0]?.messages[1]?.content).toBe('Revised paragraph')
  })

  it('reads a zip and deduplicates conversations', async () => {
    const zip = new JSZip()
    zip.file('conversations.json', JSON.stringify(chatgptExport))
    const buffer = await zip.generateAsync({ type: 'uint8array' })
    const first = await parseArchiveZip(buffer)
    const second = await parseArchiveZip(buffer)
    expect(first).toHaveLength(1)
    const known = new Set<string>()
    expect(dedupeConversations(first, known).fresh).toHaveLength(1)
    expect(dedupeConversations(second, known).skipped).toBe(1)
  })
})
