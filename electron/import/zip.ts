import { createHash } from 'node:crypto'
import JSZip from 'jszip'
import type { HistoryTurn, ImportedConversation, ProviderId } from '../../shared/types'

function fingerprint(provider: ProviderId, externalId: string, title: string, messages: HistoryTurn[]): string {
  const hash = createHash('sha1')
  hash.update(provider)
  hash.update(externalId)
  hash.update(title)
  hash.update(messages.map((message) => `${message.role}:${message.content}`).join('\n'))
  return hash.digest('hex')
}

function asText(value: unknown): string {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.map(asText).filter(Boolean).join('\n')
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    if (typeof record.text === 'string') return record.text
    if (Array.isArray(record.parts)) return record.parts.map(asText).filter(Boolean).join('\n')
    if (record.content) return asText(record.content)
  }
  return ''
}

export function parseChatGPTConversations(raw: unknown): ImportedConversation[] {
  const list = Array.isArray(raw) ? raw : []
  const out: ImportedConversation[] = []
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const conv = item as Record<string, unknown>
    const mapping = (conv.mapping ?? {}) as Record<string, { message?: Record<string, unknown>; parent?: string }>
    const nodes = Object.values(mapping)
    const messages: HistoryTurn[] = []
    const visited = new Set<string>()
    const walk = (id: string | undefined) => {
      if (!id || visited.has(id)) return
      visited.add(id)
      const node = mapping[id]
      const message = node?.message
      if (message) {
        const role = String((message.author as { role?: string } | undefined)?.role || '')
        const content = asText(message.content)
        if ((role === 'user' || role === 'assistant') && content.trim()) {
          messages.push({ role, content: content.trim() })
        }
      }
    }
    const roots = nodes.length
      ? Object.entries(mapping)
          .filter(([, node]) => !node.parent)
          .map(([id]) => id)
      : []
    const childrenOf = (id: string) =>
      Object.entries(mapping)
        .filter(([, node]) => node.parent === id)
        .map(([childId]) => childId)
    const dfs = (id: string) => {
      walk(id)
      for (const child of childrenOf(id)) dfs(child)
    }
    if (roots.length) roots.forEach(dfs)
    else {
      for (const node of nodes) {
        const message = node.message
        if (!message) continue
        const role = String((message.author as { role?: string } | undefined)?.role || '')
        const content = asText(message.content)
        if ((role === 'user' || role === 'assistant') && content.trim()) {
          messages.push({ role, content: content.trim() })
        }
      }
    }
    if (messages.length === 0) continue
    const title = String(conv.title || 'Imported ChatGPT chat')
    const externalId = String(conv.id || conv.conversation_id || title)
    const kind = /codex|code/i.test(title) ? 'code' : 'chat'
    out.push({
      provider: 'chatgpt',
      externalId,
      title,
      kind,
      project: typeof conv.project === 'string' ? conv.project : null,
      messages,
      fingerprint: fingerprint('chatgpt', externalId, title, messages)
    })
  }
  return out
}

export function parseClaudeConversations(raw: unknown): ImportedConversation[] {
  const list = Array.isArray(raw) ? raw : []
  const out: ImportedConversation[] = []
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const conv = item as Record<string, unknown>
    const rawMessages = (conv.chat_messages || conv.messages || []) as Array<Record<string, unknown>>
    const messages: HistoryTurn[] = []
    for (const message of rawMessages) {
      const sender = String(message.sender || message.role || '')
      const content = asText(message.text ?? message.content)
      if (!content.trim()) continue
      if (sender === 'human' || sender === 'user') messages.push({ role: 'user', content: content.trim() })
      else if (sender === 'assistant' || sender === 'claude') {
        messages.push({ role: 'assistant', content: content.trim() })
      }
    }
    if (messages.length === 0) continue
    const title = String(conv.name || conv.title || 'Imported Claude chat')
    const externalId = String(conv.uuid || conv.id || title)
    const kind = /code|claude code/i.test(title) || conv.project === 'code' ? 'code' : 'chat'
    out.push({
      provider: 'claude',
      externalId,
      title,
      kind,
      project: typeof conv.project === 'string' ? conv.project : null,
      messages,
      fingerprint: fingerprint('claude', externalId, title, messages)
    })
  }
  return out
}

export async function parseArchiveZip(buffer: Buffer | ArrayBuffer | Uint8Array): Promise<ImportedConversation[]> {
  const zip = await JSZip.loadAsync(buffer)
  const conversations: ImportedConversation[] = []
  const files = Object.keys(zip.files)
  for (const name of files) {
    const lower = name.toLowerCase()
    if (!lower.endsWith('.json')) continue
    const entry = zip.files[name]
    if (!entry || entry.dir) continue
    const text = await entry.async('string')
    let parsed: unknown
    try {
      parsed = JSON.parse(text)
    } catch {
      continue
    }
    if (lower.includes('conversation')) {
      const chatgpt = parseChatGPTConversations(parsed)
      const claude = parseClaudeConversations(parsed)
      if (chatgpt.length >= claude.length) conversations.push(...chatgpt)
      else conversations.push(...claude)
    }
  }
  const deduped: ImportedConversation[] = []
  const seen = new Set<string>()
  for (const conversation of conversations) {
    if (seen.has(conversation.fingerprint)) continue
    seen.add(conversation.fingerprint)
    deduped.push(conversation)
  }
  return deduped
}

export function dedupeConversations(
  conversations: ImportedConversation[],
  known: Set<string>
): { fresh: ImportedConversation[]; skipped: number } {
  const fresh: ImportedConversation[] = []
  let skipped = 0
  for (const conversation of conversations) {
    if (known.has(conversation.fingerprint)) {
      skipped += 1
      continue
    }
    known.add(conversation.fingerprint)
    fresh.push(conversation)
  }
  return { fresh, skipped }
}
