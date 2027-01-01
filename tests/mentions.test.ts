import { describe, expect, it } from 'vitest'
import { mentionQueryAtCursor, mentionedProviders, parseMentions } from '../electron/orchestrator/mentions'

describe('mention parsing', () => {
  it('parses @chatgpt @claude @grok in order', () => {
    expect(mentionedProviders('Ask @claude then @chatgpt and @grok')).toEqual(['claude', 'chatgpt', 'grok'])
  })

  it('accepts aliases including gpt and grok bot', () => {
    expect(mentionedProviders('@gpt please review, then @Grok Bot')).toEqual(['chatgpt', 'grok'])
  })

  it('ignores untagged names', () => {
    expect(mentionedProviders('Compare ChatGPT and Claude')).toEqual([])
  })

  it('dedupes repeated tags while keeping first order', () => {
    expect(mentionedProviders('@claude hi @claude again @grok')).toEqual(['claude', 'grok'])
  })

  it('returns mention query at cursor for autocomplete', () => {
    expect(mentionQueryAtCursor('hello @cl', 9)).toBe('cl')
    expect(mentionQueryAtCursor('hello', 5)).toBeNull()
  })

  it('records raw mention offsets', () => {
    const hits = parseMentions('yo @chatgpt')
    expect(hits[0]?.index).toBe(3)
  })
})
