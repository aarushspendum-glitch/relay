import type { ProviderId } from '../../shared/types'

const ALIASES: Array<{ pattern: RegExp; provider: ProviderId }> = [
  { pattern: /@chatgpt\b/gi, provider: 'chatgpt' },
  { pattern: /@chat-gpt\b/gi, provider: 'chatgpt' },
  { pattern: /@gpt\b/gi, provider: 'chatgpt' },
  { pattern: /@claude\b/gi, provider: 'claude' },
  { pattern: /@grok(?:\s*bot)?\b/gi, provider: 'grok' },
  { pattern: /@grokbot\b/gi, provider: 'grok' }
]

export interface MentionHit {
  provider: ProviderId
  index: number
  raw: string
}

export function parseMentions(text: string): MentionHit[] {
  const hits: MentionHit[] = []
  for (const alias of ALIASES) {
    alias.pattern.lastIndex = 0
    let match: RegExpExecArray | null
    while ((match = alias.pattern.exec(text)) !== null) {
      hits.push({ provider: alias.provider, index: match.index, raw: match[0] })
    }
  }
  hits.sort((a, b) => a.index - b.index || a.raw.length - b.raw.length)
  const deduped: MentionHit[] = []
  for (const hit of hits) {
    const overlap = deduped.find(
      (existing) =>
        hit.index < existing.index + existing.raw.length &&
        existing.index < hit.index + hit.raw.length
    )
    if (!overlap) deduped.push(hit)
  }
  return deduped
}

export function mentionedProviders(text: string): ProviderId[] {
  const ordered: ProviderId[] = []
  for (const hit of parseMentions(text)) {
    if (!ordered.includes(hit.provider)) ordered.push(hit.provider)
  }
  return ordered
}

export function mentionQueryAtCursor(text: string, cursor: number): string | null {
  const before = text.slice(0, cursor)
  const match = before.match(/(^|\s)@([a-zA-Z]*)$/)
  if (!match) return null
  return match[2].toLowerCase()
}

export const MENTION_OPTIONS: Array<{ provider: ProviderId; token: string; label: string }> = [
  { provider: 'chatgpt', token: '@chatgpt', label: 'ChatGPT' },
  { provider: 'claude', token: '@claude', label: 'Claude' },
  { provider: 'grok', token: '@grok', label: 'Grok' }
]
