import { describe, expect, it } from 'vitest'
import {
  isAllowedProviderUrl,
  isAllowedRelayOrigin,
  isAllowedRelayOpenUrl,
  relayOpenUrl
} from '../shared/extension-origins'

describe('extension origin allowlist', () => {
  it('allows localhost Relay origins and rejects lookalike sites', () => {
    expect(isAllowedRelayOrigin('http://localhost:4173')).toBe(true)
    expect(isAllowedRelayOrigin('http://127.0.0.1:4173')).toBe(true)
    expect(isAllowedRelayOrigin('https://evil.example')).toBe(false)
    expect(isAllowedRelayOrigin('https://relay.example', ['https://relay.example'])).toBe(true)
    expect(isAllowedRelayOrigin('javascript:alert(1)')).toBe(false)
  })

  it('only opens allowlisted Relay URLs', () => {
    expect(isAllowedRelayOpenUrl('http://127.0.0.1:4173/')).toBe(true)
    expect(isAllowedRelayOpenUrl('https://evil.example/phish')).toBe(false)
    expect(relayOpenUrl('https://evil.example')).toBe('http://127.0.0.1:4173/')
    expect(relayOpenUrl('https://relay.example', ['https://relay.example'])).toBe('https://relay.example/')
  })

  it('accepts provider thread URLs only on the matching https host', () => {
    expect(isAllowedProviderUrl('chatgpt', 'https://chatgpt.com/c/abc')).toBe(true)
    expect(isAllowedProviderUrl('claude', 'https://claude.ai/chat/abc')).toBe(true)
    expect(isAllowedProviderUrl('grok', 'https://grok.com/chat/abc')).toBe(true)
    expect(isAllowedProviderUrl('chatgpt', 'https://evil.example/c/abc')).toBe(false)
    expect(isAllowedProviderUrl('claude', 'http://claude.ai/chat/abc')).toBe(false)
    expect(isAllowedProviderUrl('grok', 'https://chatgpt.com/')).toBe(false)
  })
})
