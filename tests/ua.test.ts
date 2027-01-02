import { describe, expect, it } from 'vitest'
import {
  applyGoogleAuthHeaders,
  chromeUserAgent,
  firefoxUserAgent,
  headersForRequest,
  isGoogleAuthUrl,
  isProviderAppUrl,
  stripClientHintHeaders,
  userAgentForUrl
} from '../electron/main/ua'

const chromeUa =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/192.168.2.1 Safari/537.36'

describe('chrome user agent', () => {
  it('strips Electron tokens so OAuth providers accept the session', () => {
    const ua = chromeUserAgent(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/192.168.2.1 Safari/537.36 Electron/38.2.2 Relay/1.0.0'
    )
    expect(ua).not.toMatch(/Electron/i)
    expect(ua).toMatch(/Chrome\//)
  })
})

describe('firefox user agent', () => {
  it('matches the host OS', () => {
    expect(firefoxUserAgent('darwin')).toBe(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:134.0) Gecko/20100101 Firefox/134.0'
    )
    expect(firefoxUserAgent('win32')).toBe(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:134.0) Gecko/20100101 Firefox/134.0'
    )
    expect(firefoxUserAgent('linux')).toContain('Linux x86_64')
    expect(firefoxUserAgent('darwin')).not.toMatch(/Chrome|Electron|Sec-CH/i)
  })
})

describe('google auth url matching', () => {
  it('matches Google account and OAuth endpoints', () => {
    expect(isGoogleAuthUrl('https://accounts.google.com/signin/v2/identifier')).toBe(true)
    expect(isGoogleAuthUrl('https://accounts.google.com/o/oauth2/v2/auth?client_id=abc')).toBe(true)
    expect(isGoogleAuthUrl('https://accounts.google.com/v3/signin/challenge/pwd')).toBe(true)
    expect(isGoogleAuthUrl('https://gds.google.com/web/landing')).toBe(true)
    expect(isGoogleAuthUrl('https://accounts.youtube.com/accounts/SetSID')).toBe(true)
    expect(isGoogleAuthUrl('https://oauth2.googleapis.com/token')).toBe(true)
    expect(isGoogleAuthUrl('https://www.google.com/o/oauth2/v2/auth')).toBe(true)
    expect(isGoogleAuthUrl('https://google.com/o/oauth2/auth')).toBe(true)
  })

  it('does not match provider app domains or unrelated Google pages', () => {
    expect(isGoogleAuthUrl('https://chatgpt.com/')).toBe(false)
    expect(isGoogleAuthUrl('https://claude.ai/login')).toBe(false)
    expect(isGoogleAuthUrl('https://grok.com/')).toBe(false)
    expect(isGoogleAuthUrl('https://www.google.com/search?q=relay')).toBe(false)
    expect(isGoogleAuthUrl('not a url')).toBe(false)
  })

  it('recognizes provider return URLs', () => {
    expect(isProviderAppUrl('https://chatgpt.com/')).toBe(true)
    expect(isProviderAppUrl('https://claude.ai/new')).toBe(true)
    expect(isProviderAppUrl('https://grok.com/')).toBe(true)
    expect(isProviderAppUrl('https://accounts.google.com/')).toBe(false)
  })
})

describe('header stripping', () => {
  const headers = {
    'User-Agent': chromeUa,
    Accept: 'text/html',
    'Sec-CH-UA': '"Chromium";v="134"',
    'sec-ch-ua-mobile': '?0',
    'Sec-CH-UA-Platform': '"macOS"',
    'Sec-CH-UA-Full-Version': '"134.0.0.0"',
    'Sec-CH-UA-Full-Version-List': '"Chromium";v="134.0.0.0"',
    'Sec-CH-UA-Arch': '"arm"',
    'Sec-CH-UA-Bitness': '"64"',
    'Sec-CH-UA-Model': '""',
    'Sec-CH-UA-Platform-Version': '"15.0.0"'
  }

  it('deletes Chromium client hints case-insensitively', () => {
    const stripped = stripClientHintHeaders(headers)
    expect(Object.keys(stripped).map((key) => key.toLowerCase()).some((key) => key.startsWith('sec-ch-ua'))).toBe(
      false
    )
    expect(stripped.Accept).toBe('text/html')
    expect(stripped['User-Agent']).toBe(chromeUa)
  })

  it('overrides User-Agent and strips client hints for Google auth requests', () => {
    const firefoxUa = firefoxUserAgent('darwin')
    const next = applyGoogleAuthHeaders(headers, firefoxUa)
    expect(next['User-Agent']).toBe(firefoxUa)
    expect(next['Sec-CH-UA']).toBeUndefined()
    expect(next['sec-ch-ua-mobile']).toBeUndefined()
    expect(next['Sec-CH-UA-Platform']).toBeUndefined()
    expect(headersForRequest('https://accounts.google.com/o/oauth2/v2/auth', headers, firefoxUa)['User-Agent']).toBe(
      firefoxUa
    )
  })

  it('leaves provider requests unchanged', () => {
    const next = headersForRequest('https://chatgpt.com/', headers, firefoxUserAgent('darwin'))
    expect(next).toBe(headers)
    expect(next['User-Agent']).toBe(chromeUa)
    expect(next['Sec-CH-UA']).toBe('"Chromium";v="134"')
  })

  it('rewrites Google 2FA challenge requests without touching provider pages', () => {
    const firefoxUa = firefoxUserAgent('darwin')
    const next = headersForRequest('https://accounts.google.com/v3/signin/challenge/pwd', headers, firefoxUa)
    expect(next['User-Agent']).toBe(firefoxUa)
    expect(next['Sec-CH-UA']).toBeUndefined()
  })
})

describe('user agent switching', () => {
  it('uses Firefox on Google auth URLs and Chrome on provider domains', () => {
    const firefoxUa = firefoxUserAgent('darwin')
    expect(userAgentForUrl('https://accounts.google.com/signin', chromeUa, firefoxUa)).toBe(firefoxUa)
    expect(userAgentForUrl('https://accounts.youtube.com/accounts/SetSID', chromeUa, firefoxUa)).toBe(firefoxUa)
    expect(userAgentForUrl('https://chatgpt.com/', chromeUa, firefoxUa)).toBe(chromeUa)
    expect(userAgentForUrl('https://claude.ai/login', chromeUa, firefoxUa)).toBe(chromeUa)
    expect(userAgentForUrl('https://grok.com/', chromeUa, firefoxUa)).toBe(chromeUa)
  })
})
