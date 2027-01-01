import { describe, expect, it } from 'vitest'
import { chromeUserAgent } from '../electron/main/ua'

describe('chrome user agent', () => {
  it('strips Electron tokens so OAuth providers accept the session', () => {
    const ua = chromeUserAgent(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/192.168.2.1 Safari/537.36 Electron/38.2.2 Relay/1.0.0'
    )
    expect(ua).not.toMatch(/Electron/i)
    expect(ua).toMatch(/Chrome\//)
  })
})
