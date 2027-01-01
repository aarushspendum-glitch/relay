import type { MemoryItem, Message, ProviderId } from '../../shared/types'

const LABELS: Record<string, string> = {
  user: '[User]',
  chatgpt: '[ChatGPT]',
  claude: '[Claude]',
  grok: '[Grok]',
  system: '[Relay]'
}

export function messagesSince(
  messages: Message[],
  lastSyncedMessageId: string | null
): Message[] {
  if (!lastSyncedMessageId) return messages.slice()
  const index = messages.findIndex((message) => message.id === lastSyncedMessageId)
  if (index === -1) return messages.slice()
  return messages.slice(index + 1)
}

export function formatDeltaPrompt(options: {
  target: ProviderId
  messages: Message[]
  lastSyncedMessageId: string | null
  memory: MemoryItem[]
  memoryUpdated: boolean
  hopInstruction?: string
}): { prompt: string; included: Message[] } {
  const included = messagesSince(options.messages, options.lastSyncedMessageId).filter(
    (message) => !(message.role === 'assistant' && message.provider === options.target && message.content === '')
  )
  const lines: string[] = []
  const pinned = options.memory.filter((item) => item.pinned && item.content.trim())
  if (pinned.length > 0 && (options.memoryUpdated || !options.lastSyncedMessageId)) {
    lines.push('[Shared memory]')
    for (const item of pinned) lines.push(`- ${item.content.trim()}`)
    lines.push('')
  }
  lines.push(
    'You are in a Relay group chat with the user and other AIs. Read the new turns below and reply as yourself. Do not repeat earlier answers unless asked.'
  )
  if (options.hopInstruction) lines.push(options.hopInstruction)
  lines.push('')
  for (const message of included) {
    const tag =
      message.role === 'user'
        ? LABELS.user
        : message.provider
          ? LABELS[message.provider]
          : LABELS.system
    lines.push(`${tag}`)
    lines.push(message.content.trim())
    lines.push('')
  }
  return { prompt: lines.join('\n').trim(), included }
}

export function nextSyncedId(messages: Message[], fallback: string | null): string | null {
  if (messages.length === 0) return fallback
  return messages[messages.length - 1].id
}
