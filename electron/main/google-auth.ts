import type { Session, WebContents } from 'electron'
import {
  firefoxUserAgent,
  googleOAuthFilterUrls,
  headersForRequest,
  userAgentForUrl
} from './ua'

const installedSessions = new WeakSet<Session>()
const attachedContents = new WeakSet<WebContents>()

export function installGoogleOAuthCompat(ses: Session, chromeUa: string): void {
  if (installedSessions.has(ses)) return
  installedSessions.add(ses)
  const firefoxUa = firefoxUserAgent()
  ses.setUserAgent(chromeUa)
  ses.webRequest.onBeforeSendHeaders({ urls: googleOAuthFilterUrls() }, (details, callback) => {
    callback({
      requestHeaders: headersForRequest(details.url, details.requestHeaders, firefoxUa)
    })
  })
}

export function attachGoogleAuthUserAgent(contents: WebContents, chromeUa: string): void {
  if (attachedContents.has(contents) || contents.isDestroyed()) return
  attachedContents.add(contents)
  const firefoxUa = firefoxUserAgent()

  const sync = (url: string) => {
    if (contents.isDestroyed() || !url) return
    const next = userAgentForUrl(url, chromeUa, firefoxUa)
    if (contents.getUserAgent() !== next) contents.setUserAgent(next)
  }

  contents.setUserAgent(chromeUa)
  contents.on('did-start-navigation', (event) => {
    if (!event.isMainFrame) return
    sync(event.url)
  })
  contents.on('will-redirect', (event) => {
    if (!event.isMainFrame) return
    sync(event.url)
  })
  contents.on('did-navigate', (_event, url) => sync(url))
  contents.on('did-navigate-in-page', (_event, url, isMainFrame) => {
    if (isMainFrame) sync(url)
  })
}
