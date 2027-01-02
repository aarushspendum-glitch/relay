import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { app, BaseWindow, WebContentsView, dialog, ipcMain, session } from 'electron'
import { PROVIDERS, type ProviderId, type ProviderViewMode, type SidebarChat, type SignInViewport } from '../../shared/types'
import { PROVIDER_META } from '../../shared/providers'
import { RelayStore } from '../db/store'
import { Orchestrator } from '../orchestrator/engine'
import { parseArchiveZip } from '../import/zip'
import { loadBundledSelectors, loadRemoteSelectors } from '../adapters/selectors'
import { ProviderSession } from './providers'
import { chromeUserAgent } from './ua'
import {
  clampViewport,
  connectedToast,
  fallbackSignInBounds,
  shouldAutoReturnToRelay,
  shouldCompleteSignIn,
  SIGNIN_POLL_MS,
  windowBackground,
  type ProviderViewMode as InternalViewMode,
  type Rect
} from './view-state'

app.commandLine.appendSwitch('disable-blink-features', 'AutomationControlled')

function preloadFile(name: string): string {
  const mjs = join(__dirname, `../preload/${name}.mjs`)
  const js = join(__dirname, `../preload/${name}.js`)
  return existsSync(mjs) ? mjs : js
}

let win: BaseWindow | null = null
let relayView: WebContentsView | null = null
let store: RelayStore
let orchestrator: Orchestrator
const sessions = new Map<ProviderId, ProviderSession>()
let inspecting: ProviderId | null = null
let viewMode: InternalViewMode = 'hidden'
let signInViewport: Rect | null = null
let signInWatch: ReturnType<typeof setInterval> | null = null
let autoReturning = false
let sawUnsignedDuringSignIn = false
let activeGroupId: string | null = null

function ui() {
  return relayView?.webContents ?? null
}

function currentViewport(): Rect | null {
  if (!win || !inspecting) return null
  const [width, height] = win.getContentSize()
  if (signInViewport) return clampViewport(signInViewport, width, height)
  return fallbackSignInBounds(width, height)
}

function layout(): void {
  if (!win || !relayView) return
  const [width, height] = win.getContentSize()
  relayView.setBounds({ x: 0, y: 0, width, height })
  const viewport = currentViewport()
  for (const provider of PROVIDERS) {
    const session = sessions.get(provider)
    if (!session) continue
    if (inspecting === provider && viewport) session.showInFrame(viewport)
    else session.hideKeepAlive(win)
  }
}

function restack(): void {
  if (!win || !relayView) return
  for (const provider of PROVIDERS) {
    const session = sessions.get(provider)
    if (session) win.contentView.addChildView(session.view)
  }
  win.contentView.addChildView(relayView)
  if (inspecting) {
    const active = sessions.get(inspecting)
    if (active) win.contentView.addChildView(active.view)
  }
  layout()
}

function emitViewState(): void {
  ui()?.send('providers:inspecting', {
    provider: inspecting,
    mode: viewMode === 'hidden' ? null : viewMode
  })
}

function stopSignInWatch(): void {
  if (!signInWatch) return
  clearInterval(signInWatch)
  signInWatch = null
}

function startSignInWatch(): void {
  stopSignInWatch()
  signInWatch = setInterval(() => {
    void maybeAutoReturn()
  }, SIGNIN_POLL_MS)
}

async function maybeAutoReturn(): Promise<void> {
  if (autoReturning || !inspecting || viewMode !== 'signin') return
  const session = sessions.get(inspecting)
  if (!session) return
  autoReturning = true
  try {
    const status = await session.detectAuth()
    if (status !== 'signed_in') sawUnsignedDuringSignIn = true
    if (!inspecting || !shouldCompleteSignIn(viewMode, status, sawUnsignedDuringSignIn)) return
    const provider = inspecting
    hideProvider()
    ui()?.send('ui:toast', { message: connectedToast(PROVIDER_META[provider].label) })
    await broadcastStatus()
  } finally {
    autoReturning = false
  }
}

async function broadcastStatus(): Promise<void> {
  const statuses = []
  for (const id of PROVIDERS) {
    const session = sessions.get(id)
    statuses.push({
      id,
      status: session ? await session.detectAuth() : 'unknown',
      url: session?.currentUrl() ?? ''
    })
  }
  ui()?.send('providers:status', statuses)
  if (viewMode === 'signin') await maybeAutoReturn()
}

async function showProvider(provider: ProviderId, mode: ProviderViewMode = 'signin'): Promise<void> {
  inspecting = provider
  viewMode = mode
  signInViewport = null
  sawUnsignedDuringSignIn = false
  restack()
  emitViewState()
  if (mode === 'signin') startSignInWatch()
  else stopSignInWatch()
  if (mode === 'signin') await maybeAutoReturn()
}

function hideProvider(): void {
  inspecting = null
  viewMode = 'hidden'
  signInViewport = null
  sawUnsignedDuringSignIn = false
  stopSignInWatch()
  restack()
  emitViewState()
}

function appIconPath(): string {
  const packaged = join(process.resourcesPath, 'icon.png')
  if (existsSync(packaged)) return packaged
  return join(__dirname, '../../build/icon.png')
}

function createWindow(): void {
  win = new BaseWindow({
    width: 1440,
    height: 920,
    minWidth: 980,
    minHeight: 680,
    title: 'Relay',
    icon: appIconPath(),
    backgroundColor: windowBackground(store.getSettings().lightTheme),
    titleBarStyle: process.platform === 'darwin' ? 'hiddenInset' : 'default',
    ...(process.platform === 'darwin' ? { trafficLightPosition: { x: 16, y: 18 } } : {}),
    autoHideMenuBar: true
  })

  relayView = new WebContentsView({
    webPreferences: {
      preload: preloadFile('index'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  for (const id of PROVIDERS) {
    const session = new ProviderSession(
      id,
      (provider, payload) => {
        if (!activeGroupId) return
        void orchestrator.ingestNative(activeGroupId, provider, payload.text, payload.role)
      },
      () => {
        void broadcastStatus()
      }
    )
    sessions.set(id, session)
    session.attachBehind(win)
  }

  relayView.setBackgroundColor(windowBackground(store.getSettings().lightTheme))
  win.contentView.addChildView(relayView)
  layout()
  const relayout = () => {
    layout()
    setTimeout(() => layout(), 50)
  }
  win.on('resize', relayout)
  win.on('resized', relayout)
  win.on('maximize', relayout)
  win.on('unmaximize', relayout)
  win.on('enter-full-screen', relayout)
  win.on('leave-full-screen', relayout)
  win.on('restore', relayout)

  if (process.env.ELECTRON_RENDERER_URL) {
    void relayView.webContents.loadURL(process.env.ELECTRON_RENDERER_URL)
  } else {
    void relayView.webContents.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

function bindIpc(): void {
  ipcMain.handle('groups:list', () => store.listGroups())
  ipcMain.handle('groups:create', (_e, name?: string) => {
    const group = store.createGroup(name || 'New group')
    activeGroupId = group.id
    return group
  })
  ipcMain.handle('groups:rename', (_e, id: string, name: string) => store.renameGroup(id, name))
  ipcMain.handle('groups:delete', (_e, id: string) => store.deleteGroup(id))
  ipcMain.handle('groups:state', (_e, id: string) => {
    activeGroupId = id
    const group = store.getGroup(id)
    if (!group) throw new Error('Group not found')
    return {
      group,
      members: store.listMembers(id),
      bindings: store.listBindings(id),
      messages: store.listMessages(id),
      memory: store.listMemory(id)
    }
  })
  ipcMain.handle('groups:primary', (_e, groupId: string, provider: ProviderId) => {
    store.setPrimary(groupId, provider)
  })
  ipcMain.handle('groups:member', (_e, groupId: string, provider: ProviderId, enabled: boolean) => {
    store.setMemberEnabled(groupId, provider, enabled)
  })
  ipcMain.handle('chat:send', async (_e, groupId: string, content: string) => {
    activeGroupId = groupId
    await orchestrator.sendUserMessage(groupId, content)
  })
  ipcMain.handle('memory:list', (_e, groupId: string) => store.listMemory(groupId))
  ipcMain.handle('memory:upsert', (_e, groupId: string, content: string, id?: string) =>
    store.upsertMemory(groupId, content, id)
  )
  ipcMain.handle('memory:delete', (_e, id: string) => store.deleteMemory(id))
  ipcMain.handle('providers:status', async () => {
    const statuses = []
    for (const id of PROVIDERS) {
      const session = sessions.get(id)
      statuses.push({
        id,
        status: session ? await session.detectAuth() : 'unknown',
        url: session?.currentUrl() ?? ''
      })
    }
    return statuses
  })
  ipcMain.handle('providers:show', async (_e, provider: ProviderId) => showProvider(provider, 'signin'))
  ipcMain.handle('providers:inspect', async (_e, provider: ProviderId) => showProvider(provider, 'inspect'))
  ipcMain.handle('providers:hide', () => hideProvider())
  ipcMain.handle('providers:viewport', (_e, rect: SignInViewport) => {
    if (!inspecting || !rect) return
    signInViewport = {
      x: Number(rect.x) || 0,
      y: Number(rect.y) || 0,
      width: Number(rect.width) || 0,
      height: Number(rect.height) || 0
    }
    layout()
  })
  ipcMain.handle('import:sidebar', async (_e, provider: ProviderId) => {
    return sessions.get(provider)?.listSidebarChats() ?? []
  })
  ipcMain.handle('import:chat', async (_e, provider: ProviderId, chat: SidebarChat, groupId?: string) => {
    const session = sessions.get(provider)
    if (!session) throw new Error('Provider missing')
    await session.openThread(chat.url)
    const history = await session.readVisibleHistory()
    const group = groupId ? store.getGroup(groupId) : store.createGroup(chat.title)
    if (!group) throw new Error('Group not found')
    store.renameGroup(group.id, chat.title || group.name)
    store.updateBinding(group.id, provider, { threadUrl: chat.url, threadTitle: chat.title })
    for (const turn of history) {
      store.addMessage({
        groupId: group.id,
        role: turn.role,
        provider: turn.role === 'assistant' ? provider : null,
        content: turn.content,
        source: 'import'
      })
    }
    const messages = store.listMessages(group.id)
    if (messages.length) {
      store.updateBinding(group.id, provider, { lastSyncedMessageId: messages[messages.length - 1].id })
    }
    activeGroupId = group.id
    return store.getGroup(group.id)
  })
  ipcMain.handle('import:zip', async () => {
    const result = await dialog.showOpenDialog({
      title: 'Import ChatGPT or Claude export',
      filters: [{ name: 'ZIP archive', extensions: ['zip'] }],
      properties: ['openFile']
    })
    if (result.canceled || !result.filePaths[0]) return { imported: 0, skipped: 0 }
    const { readFile } = await import('node:fs/promises')
    const buffer = await readFile(result.filePaths[0])
    const conversations = await parseArchiveZip(buffer)
    let imported = 0
    let skipped = 0
    for (const conversation of conversations) {
      if (store.hasFingerprint(conversation.fingerprint)) {
        skipped += 1
        continue
      }
      const group = store.createGroup(conversation.title)
      for (const turn of conversation.messages) {
        store.addMessage({
          groupId: group.id,
          role: turn.role,
          provider: turn.role === 'assistant' ? conversation.provider : null,
          content: turn.content,
          source: 'import'
        })
      }
      store.rememberFingerprint(conversation.fingerprint, group.id)
      imported += 1
    }
    return { imported, skipped }
  })
  ipcMain.handle('settings:get', () => store.getSettings())
  ipcMain.handle('settings:update', async (_e, patch) => {
    const next = store.updateSettings(patch)
    const background = windowBackground(next.lightTheme)
    win?.setBackgroundColor(background)
    relayView?.setBackgroundColor(background)
    if (next.selectorsUrl) {
      try {
        await loadRemoteSelectors(next.selectorsUrl)
      } catch {
        // keep bundled selectors if the remote file is unreachable
      }
    } else {
      loadBundledSelectors()
    }
    return next
  })
  ipcMain.handle('providers:reset', async (_e, provider: ProviderId) => {
    await sessions.get(provider)?.resetSession()
    await broadcastStatus()
  })
}

app.whenReady().then(() => {
  const ses = session.defaultSession
  ses.setUserAgent(chromeUserAgent(ses.getUserAgent()))
  loadBundledSelectors()
  store = new RelayStore(join(app.getPath('userData'), 'relay.db'))
  if (store.listGroups().length === 0) store.createGroup('Relay')
  orchestrator = new Orchestrator(store, sessions, ui, (provider) => showProvider(provider, 'signin'))
  bindIpc()
  createWindow()
  const settings = store.getSettings()
  win?.setBackgroundColor(windowBackground(settings.lightTheme))
  if (settings.selectorsUrl) void loadRemoteSelectors(settings.selectorsUrl).catch(() => undefined)
  setInterval(() => {
    void broadcastStatus()
  }, 4000)

  app.on('activate', () => {
    if (!win) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
