import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { BaseWindow, BrowserWindow, WebContentsView, session } from 'electron'
import type { AuthStatus, HistoryTurn, ProviderId, SidebarChat } from '../../shared/types'
import { PROVIDER_META } from '../../shared/providers'
import {
  detectAuthScript,
  latestAssistantScript,
  listSidebarScript,
  readHistoryScript,
  sendPromptScript
} from '../adapters/page-script'
import { getSelectors } from '../adapters/selectors'
import { attachGoogleAuthUserAgent, installGoogleOAuthCompat } from './google-auth'
import { chromeUserAgent } from './ua'
import { passiveAuthStatus, shouldSkipDomAuthPoll } from './auth-poll'
import { hiddenProviderBounds, type Rect } from './view-state'

export class ProviderSession {
  readonly id: ProviderId
  readonly partition: string
  readonly view: WebContentsView

  constructor(
    id: ProviderId,
    private onExternal: (provider: ProviderId, payload: { text: string; role: string; url: string }) => void,
    private onStatus: () => void
  ) {
    this.id = id
    this.partition = `persist:${id}`
    const ses = session.fromPartition(this.partition)
    const ua = chromeUserAgent(ses.getUserAgent())
    installGoogleOAuthCompat(ses, ua)
    this.view = new WebContentsView({
      webPreferences: {
        partition: this.partition,
        preload: existsSync(join(__dirname, '../preload/provider.mjs'))
          ? join(__dirname, '../preload/provider.mjs')
          : join(__dirname, '../preload/provider.js'),
        sandbox: false,
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: false
      }
    })
    this.view.setVisible(false)
    attachGoogleAuthUserAgent(this.view.webContents, ua)
    this.attachPopupHandler(ua)
    this.view.webContents.on('did-finish-load', () => {
      this.view.webContents.send('provider:selectors', getSelectors(this.id))
      this.onStatus()
    })
    this.view.webContents.on('did-navigate', () => this.onStatus())
    this.view.webContents.on('did-navigate-in-page', () => this.onStatus())
    this.view.webContents.ipc.on(
      'provider:external',
      (_event, payload: { text: string; role: string; url: string }) => {
        this.onExternal(this.id, payload)
      }
    )
    void this.view.webContents.loadURL(PROVIDER_META[id].homeUrl)
  }

  attachBehind(win: BaseWindow): void {
    win.contentView.addChildView(this.view)
    this.hideKeepAlive(win)
  }

  hideKeepAlive(win: BaseWindow): void {
    const [width, height] = win.getContentSize()
    this.view.setBounds(hiddenProviderBounds(width, height))
    this.view.setVisible(false)
  }

  showInFrame(bounds: Rect): void {
    this.view.setBounds(bounds)
    this.view.setVisible(true)
  }

  isViewVisible(): boolean {
    return this.view.getVisible()
  }

  currentUrl(): string {
    return this.view.webContents.getURL()
  }

  async detectAuth(): Promise<AuthStatus> {
    const url = this.currentUrl()
    const loading = this.view.webContents.isLoading()
    if (shouldSkipDomAuthPoll(url, loading)) {
      return passiveAuthStatus(url, loading)
    }
    const title = this.view.webContents.getTitle().toLowerCase()
    const frameHit = this.view.webContents.mainFrame.framesInSubtree.some((frame) =>
      /cloudflare|challenge|captcha|turnstile|cdn-cgi/i.test(frame.url)
    )
    if (frameHit || title.includes('just a moment') || title.includes('verify')) {
      return 'verification_needed'
    }
    try {
      return (await this.view.webContents.executeJavaScript(detectAuthScript(getSelectors(this.id)))) as AuthStatus
    } catch {
      return 'unknown'
    }
  }

  async listSidebarChats(): Promise<SidebarChat[]> {
    try {
      return (await this.view.webContents.executeJavaScript(listSidebarScript(getSelectors(this.id)))) as SidebarChat[]
    } catch {
      return []
    }
  }

  async readVisibleHistory(): Promise<HistoryTurn[]> {
    try {
      return (await this.view.webContents.executeJavaScript(readHistoryScript(getSelectors(this.id)))) as HistoryTurn[]
    } catch {
      return []
    }
  }

  async openThread(url: string): Promise<void> {
    if (!url) return
    const current = this.currentUrl()
    if (current.split('?')[0] === url.split('?')[0]) return
    await this.view.webContents.loadURL(url)
    await this.waitForLoad()
    this.view.webContents.send('provider:selectors', getSelectors(this.id))
  }

  async sendAndStream(prompt: string, hooks: { onChunk: (text: string) => void }): Promise<string> {
    await this.waitForLoad()
    const selectors = getSelectors(this.id)
    this.view.webContents.send('provider:selectors', selectors)
    await this.view.webContents.executeJavaScript(sendPromptScript(selectors, prompt))

    const started = Date.now()
    let last = ''
    let sawStop = false
    let quietSince = Date.now()

    while (Date.now() - started < 180_000) {
      await sleep(350)
      let snapshot: { text: string; streaming: boolean }
      try {
        snapshot = (await this.view.webContents.executeJavaScript(latestAssistantScript(selectors))) as {
          text: string
          streaming: boolean
        }
      } catch {
        continue
      }
      if (snapshot.streaming) sawStop = true
      if (snapshot.text && snapshot.text !== last) {
        last = snapshot.text
        quietSince = Date.now()
        hooks.onChunk(last)
      }
      const quiet = Date.now() - quietSince > 1400
      if (last && quiet && (!snapshot.streaming || sawStop) && !snapshot.streaming) {
        return last
      }
    }
    if (last) return last
    throw new Error(`${PROVIDER_META[this.id].label} timed out`)
  }

  async resetSession(): Promise<void> {
    const ses = session.fromPartition(this.partition)
    await ses.clearStorageData()
    await ses.clearCache()
    await this.view.webContents.loadURL(PROVIDER_META[this.id].homeUrl)
  }

  private waitForLoad(): Promise<void> {
    if (!this.view.webContents.isLoading()) return Promise.resolve()
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(), 15_000)
      this.view.webContents.once('did-finish-load', () => {
        clearTimeout(timer)
        resolve()
      })
    })
  }

  private attachPopupHandler(chromeUa: string): void {
    this.view.webContents.setWindowOpenHandler(() => {
      return {
        action: 'allow',
        overrideBrowserWindowOptions: {
          width: 520,
          height: 740,
          autoHideMenuBar: true,
          webPreferences: {
            partition: this.partition,
            sandbox: false,
            contextIsolation: true,
            nodeIntegration: false,
            backgroundThrottling: false
          }
        }
      }
    })
    this.view.webContents.on('did-create-window', (child) => {
      this.prepareAuthPopup(child, chromeUa)
    })
  }

  private prepareAuthPopup(child: BrowserWindow, chromeUa: string): void {
    attachGoogleAuthUserAgent(child.webContents, chromeUa)
    child.webContents.setWindowOpenHandler(() => ({
      action: 'allow',
      overrideBrowserWindowOptions: {
        width: 520,
        height: 740,
        autoHideMenuBar: true,
        webPreferences: {
          partition: this.partition,
          sandbox: false,
          contextIsolation: true,
          nodeIntegration: false,
          backgroundThrottling: false
        }
      }
    }))
    child.webContents.on('did-create-window', (nested) => {
      this.prepareAuthPopup(nested, chromeUa)
    })

    const origin = PROVIDER_META[this.id].origin
    const maybeClose = (next: string) => {
      try {
        const parsed = new URL(next)
        if (parsed.origin === origin && !/login|auth|oauth|challenge/i.test(parsed.href)) {
          if (!child.isDestroyed()) child.close()
          this.onStatus()
        }
      } catch {
        // ignore invalid urls
      }
    }
    child.webContents.on('did-navigate', (_event, next) => maybeClose(next))
    child.webContents.on('did-redirect-navigation', (_event, next) => maybeClose(next))
    child.webContents.on('did-finish-load', () => maybeClose(child.webContents.getURL()))
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
