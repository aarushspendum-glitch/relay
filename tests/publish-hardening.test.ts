import { describe, expect, it } from 'vitest'
import { isAllowedRelayOrigin, isLocalRelayOrigin } from '../shared/relay-origin.ts'
import { parseSelectorUrl } from '../shared/selector-url.ts'
import { sanitizeHtml } from '../src/runtime/sanitize-html.ts'
import { RoomStore } from '../server/rooms.ts'

describe('publish hardening', () => {
  it('allows local Relay origins and rejects unmarked remote sites until they are approved', () => {
    expect(isLocalRelayOrigin('http://127.0.0.1:8787')).toBe(true)
    expect(isAllowedRelayOrigin('https://evil.example')).toBe(false)
    expect(isAllowedRelayOrigin('https://relay.example', ['https://relay.example'])).toBe(true)
  })

  it('strips unsafe markdown HTML while keeping ordinary formatting', () => {
    const clean = sanitizeHtml(
      '<p>Hello <strong>world</strong></p><img src=x onerror=alert(1)><a href="javascript:alert(1)">x</a><script>alert(1)</script>'
    )
    expect(clean).toContain('<strong>world</strong>')
    expect(clean).not.toMatch(/onerror|javascript:|<script|<img/i)
  })

  it('rejects private or credentialed selector URLs', () => {
    expect(() => parseSelectorUrl('https://example.com/selectors.json')).not.toThrow()
    expect(() => parseSelectorUrl('http://example.com/selectors.json')).toThrow(/https/)
    expect(() => parseSelectorUrl('https://192.168.0.5/selectors.json')).toThrow(/private/)
    expect(() => parseSelectorUrl('https://user:pass@example.com/selectors.json')).toThrow(/credentials/)
    expect(() => parseSelectorUrl('file:///etc/passwd')).toThrow(/http/)
  })

  it('rate-limits unauthenticated room registration', () => {
    const store = new RoomStore()
    for (let i = 0; i < 8; i += 1) store.registerHost('https://relay.example', 'web', '203.0.113.10')
    expect(() => store.registerHost('https://relay.example', 'web', '203.0.113.10')).toThrow(/Too many/)
    expect(store.registerHost('https://relay.example', 'web', '203.0.113.11').pairingCode).toHaveLength(6)
  })
})
