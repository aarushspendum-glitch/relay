import type { Session, WebContents } from 'electron'
import { firefoxUserAgent, googleOAuthFilterUrls, headersForRequest } from './ua'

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
  // Keep a stable Chrome UA on the page. Google OAuth gets a Firefox UA only
  // through onBeforeSendHeaders so 2FA redirects are never interrupted.
  contents.setUserAgent(chromeUa)
}
