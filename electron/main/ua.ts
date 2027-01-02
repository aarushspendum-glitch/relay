export const FIREFOX_VERSION = '134.0'

export const CLIENT_HINT_HEADERS = [
  'sec-ch-ua',
  'sec-ch-ua-mobile',
  'sec-ch-ua-platform',
  'sec-ch-ua-full-version',
  'sec-ch-ua-full-version-list',
  'sec-ch-ua-arch',
  'sec-ch-ua-bitness',
  'sec-ch-ua-model',
  'sec-ch-ua-platform-version'
] as const

const GOOGLE_OAUTH_FILTER_URLS = [
  '*://accounts.google.com/*',
  '*://gds.google.com/*',
  '*://accounts.youtube.com/*',
  '*://oauth2.googleapis.com/*',
  '*://*.google.com/o/oauth2/*',
  '*://google.com/o/oauth2/*'
]

export function chromeUserAgent(original: string, platform: NodeJS.Platform = process.platform): string {
  const stripped = original
    .replace(/\sElectron\/\S+/g, '')
    .replace(/\srelay\/\S+/gi, '')
    .replace(/\sRelay\/\S+/g, '')
  if (/Chrome\/\d+/.test(stripped) && !/Electron/i.test(stripped)) return stripped
  return fallbackChromeUserAgent(platform)
}

export function chromeVersion(): string {
  return process.versions.chrome || '192.168.2.1'
}

export function fallbackChromeUserAgent(platform: NodeJS.Platform = process.platform): string {
  const version = chromeVersion()
  if (platform === 'win32') {
    return `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${version} Safari/537.36`
  }
  if (platform === 'linux') {
    return `Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${version} Safari/537.36`
  }
  return `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${version} Safari/537.36`
}

export function firefoxUserAgent(platform: NodeJS.Platform = process.platform): string {
  if (platform === 'win32') {
    return `Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:${FIREFOX_VERSION}) Gecko/20100101 Firefox/${FIREFOX_VERSION}`
  }
  if (platform === 'linux') {
    return `Mozilla/5.0 (X11; Linux x86_64; rv:${FIREFOX_VERSION}) Gecko/20100101 Firefox/${FIREFOX_VERSION}`
  }
  return `Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:${FIREFOX_VERSION}) Gecko/20100101 Firefox/${FIREFOX_VERSION}`
}

export function isGoogleAuthUrl(raw: string): boolean {
  try {
    const url = new URL(raw)
    const host = url.hostname.toLowerCase()
    const path = url.pathname.toLowerCase()
    if (host === 'accounts.google.com' || host === 'accounts.youtube.com' || host === 'gds.google.com') return true
    if (host === 'oauth2.googleapis.com') return true
    if ((host === 'google.com' || host.endsWith('.google.com')) && path.includes('/o/oauth2')) return true
    return false
  } catch {
    return false
  }
}

export function isProviderAppUrl(raw: string): boolean {
  try {
    const host = new URL(raw).hostname.toLowerCase()
    return (
      host === 'chatgpt.com' ||
      host.endsWith('.chatgpt.com') ||
      host === 'chat.openai.com' ||
      host === 'claude.ai' ||
      host.endsWith('.claude.ai') ||
      host === 'grok.com' ||
      host.endsWith('.grok.com')
    )
  } catch {
    return false
  }
}

export function userAgentForUrl(
  url: string,
  chromeUa: string,
  firefoxUa: string = firefoxUserAgent()
): string {
  return isGoogleAuthUrl(url) ? firefoxUa : chromeUa
}

export function stripClientHintHeaders(headers: Record<string, string>): Record<string, string> {
  const next: Record<string, string> = {}
  for (const [key, value] of Object.entries(headers)) {
    const lower = key.toLowerCase()
    if (lower.startsWith('sec-ch-ua')) continue
    next[key] = value
  }
  return next
}

export function applyGoogleAuthHeaders(
  headers: Record<string, string>,
  firefoxUa: string = firefoxUserAgent()
): Record<string, string> {
  const next = stripClientHintHeaders(headers)
  let replaced = false
  for (const key of Object.keys(next)) {
    if (key.toLowerCase() === 'user-agent') {
      next[key] = firefoxUa
      replaced = true
    }
  }
  if (!replaced) next['User-Agent'] = firefoxUa
  return next
}

export function headersForRequest(
  url: string,
  headers: Record<string, string>,
  firefoxUa: string = firefoxUserAgent()
): Record<string, string> {
  if (!isGoogleAuthUrl(url)) return headers
  return applyGoogleAuthHeaders(headers, firefoxUa)
}

export function googleOAuthFilterUrls(): string[] {
  return [...GOOGLE_OAUTH_FILTER_URLS]
}
