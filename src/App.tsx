import { useEffect, useMemo, useRef, useState } from 'react'
import {
  PROVIDERS,
  type AppSettings,
  type AuthStatus,
  type Group,
  type MemoryItem,
  type Message,
  type ProviderId,
  type ProviderStatus,
  type ProviderViewMode,
  type SidebarChat
} from '../shared/types'
import { PROVIDER_META } from '../shared/providers'
import { Markdown } from './components/Markdown'
import { ProviderLogo, RelayLogo, RelayMark } from './components/Logos'
import {
  IconChevron,
  IconClose,
  IconCopy,
  IconDesktop,
  IconHandoff,
  IconImport,
  IconLink,
  IconMoon,
  IconMore,
  IconNotes,
  IconPaperclip,
  IconPlus,
  IconReplay,
  IconRoute,
  IconSearch,
  IconSend,
  IconSettings,
  IconSidebar,
  IconSliders,
  IconSplit,
  IconSun
} from './components/Icons'
import {
  IMPORT_SOURCES,
  PROVIDER_ROLE,
  YOUR_AI_ROWS,
  displayName,
  providerFromSignInError,
  statusCopy,
  yourAiAction
} from './ui'
import { SIDEBAR_MAX, SIDEBAR_MIN, readSidebarWidth } from './sidebar'
import { ExtensionSetupCard } from './components/ExtensionSetup'
import { PairDesktopCard } from './components/PairDesktop'
import { ConnectPhoneCard } from './components/ConnectPhone'
import type { RemoteRelayStatus } from '../shared/web-types'
import {
  connectionPillLabel,
  connectionPillTone,
  isMobileViewport,
  isPhoneBrowser,
  sendBlockedReason,
  shouldShowConnectPhone,
  shouldShowExtensionBanner,
  shouldShowPairCard,
  type BridgeUiMode
} from './runtime/mobile'
import type { ExtensionConnectionStatus } from '../shared/web-types'

const MENTION_OPTIONS = [
  { token: '@chatgpt', label: 'ChatGPT', id: 'chatgpt' as const, grokBot: false },
  { token: '@claude', label: 'Claude', id: 'claude' as const, grokBot: false },
  { token: '@grok', label: 'Grok Bot', id: 'grok' as const, grokBot: true },
  { token: '@grok', label: 'Grok', id: 'grok' as const, grokBot: false }
]

function UserText({ text }: { text: string }) {
  const parts = text.split(/(@(?:chatgpt|claude|grok)\b)/gi)
  return (
    <>
      {parts.map((part, index) =>
        /^@(chatgpt|claude|grok)$/i.test(part) ? (
          <span key={index} className="mention">
            {part}
          </span>
        ) : (
          <span key={index}>{part}</span>
        )
      )}
    </>
  )
}

type SettingsPane = 'root' | 'models' | 'routing' | 'desktop' | 'backups' | 'help' | 'extension' | 'phone'

export default function App() {
  const [groups, setGroups] = useState<Group[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [memory, setMemory] = useState<MemoryItem[]>([])
  const [primary, setPrimary] = useState<ProviderId>('chatgpt')
  const [members, setMembers] = useState<Record<ProviderId, boolean>>({ chatgpt: true, claude: true, grok: true })
  const [statuses, setStatuses] = useState<ProviderStatus[]>([])
  const [draft, setDraft] = useState('')
  const [inspecting, setInspecting] = useState<ProviderId | null>(null)
  const [viewMode, setViewMode] = useState<ProviderViewMode | null>(null)
  const [toast, setToast] = useState('')
  const [notesOpen, setNotesOpen] = useState(false)
  const [splitView, setSplitView] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsPane, setSettingsPane] = useState<SettingsPane>('root')
  const [yourAisOpen, setYourAisOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [importProvider, setImportProvider] = useState<ProviderId | null>(null)
  const [importGrokBot, setImportGrokBot] = useState(false)
  const [sidebarChats, setSidebarChats] = useState<SidebarChat[]>([])
  const [chatKind, setChatKind] = useState<'chat' | 'code'>('chat')
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const [errorProvider, setErrorProvider] = useState<ProviderId | null>(null)
  const [busy, setBusy] = useState(false)
  const [mention, setMention] = useState<string | null>(null)
  const [collapsed, setCollapsed] = useState(() => typeof window !== 'undefined' && window.innerWidth < 768)
  const [mobile, setMobile] = useState(() => typeof window !== 'undefined' && isMobileViewport(window.innerWidth))
  const [remoteStatus, setRemoteStatus] = useState<RemoteRelayStatus>(
    () =>
      window.relayRemote?.getStatus() ?? {
        role: 'idle',
        paired: false,
        hosting: false,
        hostOnline: false,
        hostKind: null,
        pairingCode: null,
        pairingUrl: null,
        expiresAt: null,
        serverUrl: typeof window !== 'undefined' ? window.location.origin : '',
        error: null
      }
  )
  const [sidebarWidth, setSidebarWidth] = useState(readSidebarWidth)
  const [resizing, setResizing] = useState(false)
  const [primaryMenu, setPrimaryMenu] = useState(false)
  const [handoffFor, setHandoffFor] = useState<string | null>(null)
  const [moreFor, setMoreFor] = useState<string | null>(null)
  const [extensionStatus, setExtensionStatus] = useState<ExtensionConnectionStatus>({
    connected: false,
    version: null,
    error: null
  })
  const threadRef = useRef<HTMLDivElement>(null)
  const signInViewportRef = useRef<HTMLDivElement>(null)
  const sidebarWidthRef = useRef(sidebarWidth)
  sidebarWidthRef.current = sidebarWidth

  const active = groups.find((group) => group.id === activeId) ?? null
  const web = window.relay?.platform === 'web'
  const mac =
    window.relay?.platform === 'darwin' ||
    (typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent))
  const light = Boolean(settings?.lightTheme)
  const landing = messages.length === 0
  const signedInCount = statuses.filter((item) => item.status === 'signed_in').length

  async function refreshGroups(selectId?: string) {
    const list = await window.relay.listGroups()
    setGroups(list)
    const next = selectId || activeId || list[0]?.id || null
    if (next) await loadGroup(next)
  }

  async function loadGroup(id: string) {
    const state = await window.relay.getGroupState(id)
    setActiveId(id)
    setMessages(state.messages)
    setMemory(state.memory)
    setPrimary(state.group.primaryProvider)
    const nextMembers = { chatgpt: true, claude: true, grok: true }
    for (const member of state.members) nextMembers[member.provider] = member.enabled
    setMembers(nextMembers)
  }

  useEffect(() => {
    void (async () => {
      await refreshGroups()
      setStatuses(await window.relay.getProviderStatuses())
      setSettings(await window.relay.getSettings())
    })()
    const offStatus = window.relay.onProviderStatus(setStatuses)
    const offInspect = window.relay.onInspecting((state) => {
      setInspecting(state.provider)
      setViewMode(state.mode)
    })
    const offToast = window.relay.onToast((event) => {
      setToast(event.message)
    })
    const offChanged = window.relay.onMessagesChanged((groupId) => {
      void loadGroup(groupId)
    })
    const offChunk = window.relay.onChunk((event) => {
      setMessages((current) =>
        current.map((message) => (message.id === event.messageId ? { ...message, content: event.text } : message))
      )
    })
    const offError = window.relay.onError((event) => {
      setError(event.error)
      setErrorProvider(event.provider ?? providerFromSignInError(event.error))
    })
    const offExtension = window.relayWeb?.onExtensionStatus(setExtensionStatus)
    const offRemote = window.relayRemote?.onStatus(setRemoteStatus)
    return () => {
      offStatus()
      offInspect()
      offToast()
      offChanged()
      offChunk()
      offError()
      offExtension?.()
      offRemote?.()
    }
  }, [])

  useEffect(() => {
    const onResize = () => {
      const nextMobile = isMobileViewport(window.innerWidth)
      setMobile(nextMobile)
      if (nextMobile) setCollapsed(true)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight })
  }, [messages])

  useEffect(() => {
    document.documentElement.classList.toggle('light', light)
    document.body.classList.toggle('light', light)
    document.documentElement.style.colorScheme = light ? 'light' : 'dark'
  }, [light])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 2800)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (!inspecting) return
    let observer: ResizeObserver | null = null
    let frame = 0
    const report = () => {
      const node = signInViewportRef.current
      if (!node) return
      const rect = node.getBoundingClientRect()
      void window.relay.reportSignInViewport({
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height
      })
    }
    const start = () => {
      const node = signInViewportRef.current
      if (!node) {
        frame = window.requestAnimationFrame(start)
        return
      }
      report()
      observer = new ResizeObserver(report)
      observer.observe(node)
      window.addEventListener('resize', report)
    }
    start()
    return () => {
      window.cancelAnimationFrame(frame)
      observer?.disconnect()
      window.removeEventListener('resize', report)
    }
  }, [inspecting, viewMode])

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        if (searchOpen) {
          event.preventDefault()
          setSearchOpen(false)
          return
        }
        if (importOpen) {
          event.preventDefault()
          setImportOpen(false)
          return
        }
        if (yourAisOpen) {
          event.preventDefault()
          setYourAisOpen(false)
          return
        }
        if (settingsOpen) {
          event.preventDefault()
          setSettingsOpen(false)
          return
        }
        if (inspecting) {
          event.preventDefault()
          void window.relay.hideProvider()
          return
        }
        if (moreFor) {
          event.preventDefault()
          setMoreFor(null)
        }
        return
      }
      const meta = event.metaKey || event.ctrlKey
      if (meta && event.shiftKey && event.key.toLowerCase() === 'o') {
        event.preventDefault()
        void createChat()
      }
      if (meta && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setSearchOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [searchOpen, importOpen, yourAisOpen, settingsOpen, inspecting, moreFor])

  const filteredChats = useMemo(() => {
    return sidebarChats.filter((chat) => {
      if (importProvider !== 'grok' && chat.kind !== chatKind) return false
      const hay = `${chat.title} ${chat.project ?? ''}`.toLowerCase()
      return hay.includes(query.toLowerCase())
    })
  }, [sidebarChats, chatKind, query, importProvider])

  const mentionChoices = MENTION_OPTIONS.filter((option) =>
    mention === null
      ? false
      : option.token.slice(1).startsWith(mention) || option.label.toLowerCase().startsWith(mention)
  )

  const visibleGroups = groups.filter((group) => group.name.toLowerCase().includes(searchQuery.toLowerCase()))

  async function createChat() {
    const group = await window.relay.createGroup('New chat')
    await refreshGroups(group.id)
  }

  async function send(text = draft) {
    if (!activeId || !text.trim() || busy) return
    const blocked = sendBlockedReason({
      mode: isPhoneBrowser() ? 'phone' : window.relay?.platform === 'web' ? 'desktop-web' : 'electron',
      paired: Boolean(window.relayRemote?.getStatus().paired),
      hostOnline: Boolean(window.relayRemote?.getStatus().hostOnline)
    })
    if (blocked) {
      setError(blocked)
      return
    }
    const content = text.trim()
    setDraft('')
    setMention(null)
    setBusy(true)
    setError('')
    setErrorProvider(null)
    try {
      await window.relay.sendMessage(activeId, content)
      await loadGroup(activeId)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  async function openImport(provider: ProviderId, grokBot = false) {
    setImportProvider(provider)
    setImportGrokBot(grokBot)
    setQuery('')
    setChatKind('chat')
    const status = statuses.find((item) => item.id === provider)?.status
    if (status !== 'signed_in') {
      setImportOpen(false)
      await window.relay.showProvider(provider)
      return
    }
    setSidebarChats(await window.relay.listSidebarChats(provider))
  }

  async function saveSettings(patch: Partial<AppSettings>) {
    setSettings(await window.relay.updateSettings(patch))
  }

  function startSidebarResize(event: React.PointerEvent<HTMLDivElement>) {
    event.preventDefault()
    event.currentTarget.setPointerCapture(event.pointerId)
    setResizing(true)
    const onMove = (moveEvent: PointerEvent) => {
      const next = Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, moveEvent.clientX))
      setSidebarWidth(next)
    }
    const onUp = () => {
      setResizing(false)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      try {
        localStorage.setItem('relay.sidebarWidth', String(sidebarWidthRef.current))
      } catch {
        // ignore unavailable storage
      }
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
  }

  if (!settings) return <div className="app" />

  const phone = isPhoneBrowser()
  const bridgeMode: BridgeUiMode = phone ? 'phone' : web ? 'desktop-web' : 'electron'
  const bridgeUi = {
    mode: bridgeMode,
    paired: remoteStatus.paired,
    hostOnline: remoteStatus.hostOnline,
    extensionConnected: extensionStatus.connected,
    hosting: remoteStatus.hosting
  }
  const blockedSend = sendBlockedReason(bridgeUi)
  const title = landing ? 'General' : active?.name ?? 'General'
  const primaryLabel = displayName(primary, primary === 'grok')
  const composer = (
    <div className="composer-wrap">
      {mention !== null && mentionChoices.length > 0 && (
        <div className="mentions">
          {mentionChoices.map((option) => (
            <button
              key={`${option.token}-${option.label}`}
              onClick={() => {
                setDraft((current) => current.replace(/@([a-zA-Z]*)$/, `${option.token} `))
                setMention(null)
              }}
            >
              <ProviderLogo id={option.id} grokBot={option.grokBot} size={18} /> {option.label}
            </button>
          ))}
        </div>
      )}
      {primaryMenu && (
        <div className="provider-menu">
          {PROVIDERS.map((id) => (
            <button
              key={id}
              className={id === primary ? 'on' : ''}
              onClick={async () => {
                setPrimary(id)
                setPrimaryMenu(false)
                if (activeId) await window.relay.setPrimary(activeId, id)
              }}
            >
              <ProviderLogo id={id} grokBot={id === 'grok'} size={18} />
              {displayName(id, id === 'grok')}
            </button>
          ))}
        </div>
      )}
      <div className="composer">
        <textarea
          value={draft}
          placeholder={`Message ${primaryLabel} or @mention an AI…`}
          onChange={(event) => {
            const value = event.target.value
            setDraft(value)
            const match = value.slice(0, event.target.selectionStart).match(/(^|\s)@([a-zA-Z]*)$/)
            setMention(match ? match[2].toLowerCase() : null)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault()
              void send()
            }
          }}
        />
        <div className="composer-bar">
          <button
            className="icon-ghost"
            aria-label="Attach"
            onClick={async () => {
              const result = await window.relay.importArchive()
              await refreshGroups()
              setError(result.imported ? '' : result.skipped ? `Imported ${result.imported}, skipped ${result.skipped}` : '')
            }}
          >
            <IconPaperclip />
          </button>
          <button className="primary-pill" onClick={() => setPrimaryMenu((value) => !value)}>
            <ProviderLogo id={primary} grokBot={primary === 'grok'} size={18} />
            {primaryLabel}
            <IconChevron />
          </button>
          <button
            className={`send ${draft.trim() ? 'ready' : ''}`}
            onClick={() => void send()}
            disabled={busy || !draft.trim()}
            aria-label="Send"
          >
            <IconSend />
          </button>
        </div>
      </div>
    </div>
  )

  return (
    <div
      className={`app ${mac ? 'mac' : ''} ${light ? 'light' : ''} ${collapsed ? 'collapsed' : ''} ${resizing ? 'resizing' : ''} ${mobile ? 'mobile' : ''}`}
      style={{ ['--sidebar-width' as string]: `${collapsed ? 0 : sidebarWidth}px` }}
    >
      {!settings.onboardingComplete && (
        <Onboarding
          onDone={async () => {
            await saveSettings({ onboardingComplete: true })
          }}
        />
      )}

      <aside className="sidebar">
        <div className="sidebar-title">
          <span className="sidebar-title-brand">
            <RelayLogo size={18} />
            <span className="sidebar-title-label">Relay</span>
          </span>
          <button className="icon-ghost" onClick={() => setCollapsed(true)} aria-label="Hide sidebar">
            <IconSidebar />
          </button>
        </div>
        <div className="side-actions">
          <button className="side-row" onClick={() => void createChat()}>
            <IconPlus />
            New chat
            <span className="kbd" aria-hidden="true">
              {mac ? '⇧⌘O' : 'Ctrl+Shift+O'}
            </span>
            <span className="sr-only">{mac ? 'Shift Command O' : 'Control Shift O'}</span>
          </button>
          <button className="side-row" onClick={() => setSearchOpen(true)}>
            <IconSearch />
            Search chats
            <span className="kbd" aria-hidden="true">
              {mac ? '⌘K' : 'Ctrl+K'}
            </span>
            <span className="sr-only">{mac ? 'Command K' : 'Control K'}</span>
          </button>
          <button
            className="side-row"
            onClick={() => {
              setImportOpen(true)
              setImportProvider(null)
            }}
          >
            <IconImport />
            Import chat
          </button>
          <button className={`side-row ${notesOpen ? 'active' : ''}`} onClick={() => setNotesOpen((value) => !value)}>
            <IconNotes />
            Project notes
          </button>
        </div>

        {groups.length > 0 && (
          <>
            <div className="side-label">Chats</div>
            <div className="chat-list">
              {groups.map((group) => (
                <button
                  key={group.id}
                  className={`chat-item ${group.id === activeId ? 'active' : ''}`}
                  title={group.name}
                  onClick={() => {
                    void loadGroup(group.id)
                    if (mobile) setCollapsed(true)
                  }}
                >
                  <span className="chat-item-title">{group.name}</span>
                  <span className="chat-item-meta">
                    <ProviderLogo id={group.primaryProvider} grokBot={group.primaryProvider === 'grok'} size={16} />
                  </span>
                </button>
              ))}
            </div>
          </>
        )}

        <div className="side-foot">
          <button
            type="button"
            className="side-row"
            onClick={() => {
              setSettingsPane('root')
              setSettingsOpen(true)
            }}
          >
            <IconSettings />
            Settings
          </button>
          <button
            type="button"
            className="theme-toggle"
            aria-label={light ? 'Switch to dark theme' : 'Switch to light theme'}
            onClick={() => void saveSettings({ lightTheme: !light })}
          >
            {light ? <IconMoon /> : <IconSun />}
          </button>
        </div>
      </aside>

      {mobile && !collapsed && <button type="button" className="sidebar-backdrop" aria-label="Close sidebar" onClick={() => setCollapsed(true)} />}
      {!collapsed && !mobile && <div className="sidebar-resizer" onPointerDown={startSidebarResize} />}

      <div className="workspace">
        <header className="topbar">
          {(collapsed || mobile) && (
            <button
              className="icon-ghost"
              onClick={() => setCollapsed((value) => (mobile ? !value : false))}
              aria-label={collapsed ? 'Show sidebar' : 'Hide sidebar'}
            >
              <IconSidebar />
            </button>
          )}
          <div className="chat-title">{title}</div>
          {!landing && active?.name === 'Focus timer' && <span className="example-tag">Example</span>}
          <div className="spacer" />
          {(phone || remoteStatus.paired || remoteStatus.hosting || web) && (
            <button
              type="button"
              className={`connection-pill ${connectionPillTone(bridgeUi)}`}
              onClick={() => {
                setSettingsPane('phone')
                setSettingsOpen(true)
              }}
            >
              {connectionPillLabel(bridgeUi)}
            </button>
          )}
          <button className="your-ais" onClick={() => setYourAisOpen(true)}>
            <IconLink />
            Your AIs
            <span className="status-mini">{signedInCount ? `${signedInCount} connected` : 'Import only'}</span>
            <IconChevron />
          </button>
          {!landing && (
            <>
              <button
                className="top-chip"
                onClick={() => {
                  const lastUser = [...messages].reverse().find((message) => message.role === 'user')
                  if (lastUser) void send(lastUser.content)
                }}
              >
                <IconReplay />
                Replay
              </button>
              <button className="icon-ghost" onClick={() => setSplitView((value) => !value)} aria-label="Split view">
                <IconSplit />
              </button>
              <button className="icon-ghost" aria-label="Chat options" onClick={() => setMoreFor(moreFor ? null : 'chat')}>
                <IconMore />
              </button>
            </>
          )}
        </header>

        <div className="body">
          <main className={`chat ${landing ? '' : 'has-thread'}`}>
            {shouldShowPairCard(bridgeUi) && (
              <PairDesktopCard
                error={remoteStatus.error}
                onPair={async (code) => {
                  await window.relayRemote?.pairWithCode(code)
                  await refreshGroups()
                  setStatuses(await window.relay.getProviderStatuses())
                }}
              />
            )}
            {phone && remoteStatus.paired && !remoteStatus.hostOnline && (
              <div className="status-banner" role="status">
                <p>Desktop offline — open Relay on your Mac or Chrome to send. You can still browse past chats.</p>
              </div>
            )}
            {shouldShowExtensionBanner(bridgeUi) && (
              <ExtensionSetupCard
                status={extensionStatus}
                providers={statuses}
                onSignIn={(provider) => void window.relay.showProvider(provider)}
                onRefresh={() => {
                  void window.relayWeb?.refreshExtensionStatus().then(setExtensionStatus)
                  void window.relay.getProviderStatuses().then(setStatuses)
                }}
              />
            )}
            {shouldShowConnectPhone(bridgeUi) && !remoteStatus.hosting && extensionStatus.connected && web && (
              <div className="status-banner">
                <p>Use this computer as the desktop host for your phone.</p>
                <button
                  type="button"
                  className="status-signin"
                  onClick={() => {
                    setSettingsPane('phone')
                    setSettingsOpen(true)
                  }}
                >
                  Connect Phone
                </button>
              </div>
            )}
            {error && (
              <div className="status-banner" role="status">
                <p>{error}</p>
                {(errorProvider || providerFromSignInError(error)) && (
                  <button
                    type="button"
                    className="status-signin"
                    onClick={() => {
                      const provider = errorProvider || providerFromSignInError(error)
                      if (provider) void window.relay.showProvider(provider)
                    }}
                  >
                    Sign in
                  </button>
                )}
                <button
                  type="button"
                  className="icon-ghost"
                  aria-label="Dismiss"
                  onClick={() => {
                    setError('')
                    setErrorProvider(null)
                  }}
                >
                  <IconClose />
                </button>
              </div>
            )}
            {landing ? (
              <div className="landing">
                <div className="logo-row">
                  <ProviderLogo id="chatgpt" size={24} />
                  <ProviderLogo id="claude" size={24} />
                  <ProviderLogo id="grok" size={24} />
                </div>
                <h1>Start a group chat</h1>
                <p>Import is ready. Enable replies to chat here.</p>
                {composer}
              </div>
            ) : (
              <div className="thread" ref={threadRef}>
                {messages.map((message) => {
                  const provider = message.provider ?? 'chatgpt'
                  const grokBot = provider === 'grok'
                  if (message.role === 'user') {
                    return (
                      <article key={message.id} className="turn user">
                        <div className="you-label">You</div>
                        <div className="bubble user">
                          <UserText text={message.content} />
                        </div>
                      </article>
                    )
                  }
                  return (
                    <article key={message.id} className="turn assistant">
                      <div className="assistant-head">
                        <ProviderLogo id={provider} grokBot={grokBot} size={18} />
                        <strong>{displayName(provider, grokBot)}</strong>
                        <span className="role-tag">{PROVIDER_ROLE[provider]}</span>
                      </div>
                      <div className="assistant-body">
                        {message.content ? <Markdown text={message.content} /> : <div className="typing">Working…</div>}
                      </div>
                      {message.content && (
                        <div className="turn-actions">
                          <button className="handoff" onClick={() => setHandoffFor(handoffFor === message.id ? null : message.id)}>
                            <IconHandoff />
                            Hand off
                          </button>
                          <div className="right">
                            <button
                              className="icon-ghost"
                              aria-label="Copy"
                              onClick={() => void navigator.clipboard.writeText(message.content)}
                            >
                              <IconCopy />
                            </button>
                            <button className="icon-ghost" aria-label="More" onClick={() => setMoreFor(moreFor === message.id ? null : message.id)}>
                              <IconMore />
                            </button>
                          </div>
                          {handoffFor === message.id && (
                            <div className="provider-menu" style={{ position: 'relative', bottom: 'auto', left: 8 }}>
                              {PROVIDERS.filter((id) => id !== provider).map((id) => (
                                <button
                                  key={id}
                                  onClick={() => {
                                    setHandoffFor(null)
                                    void send(`@${id} Continue from this reply:\n\n${message.content}`)
                                  }}
                                >
                                  <ProviderLogo id={id} grokBot={id === 'grok'} size={18} />
                                  {displayName(id, id === 'grok')}
                                </button>
                              ))}
                            </div>
                          )}
                          {moreFor === message.id && (
                            <div className="provider-menu" style={{ position: 'relative', bottom: 'auto', left: 8 }}>
                              <button onClick={() => void window.relay.inspectProvider(provider)}>Inspect view</button>
                              <button
                                onClick={() => {
                                  void navigator.clipboard.writeText(message.content)
                                  setMoreFor(null)
                                }}
                              >
                                Copy reply
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </article>
                  )
                })}
                <button className="latest-pill" onClick={() => threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight })}>
                  Latest messages
                </button>
              </div>
            )}

            {!landing && composer}
          </main>

          {(notesOpen || splitView) && activeId && (
            <aside className={`notes-panel ${splitView ? 'split-notes' : ''}`}>
              <div className="side-head">
                <h2>Project notes</h2>
                <button
                  className="icon-ghost"
                  onClick={() => {
                    setNotesOpen(false)
                    setSplitView(false)
                  }}
                >
                  <IconClose />
                </button>
              </div>
              <div className="section">
                <MemoryEditor
                  onSave={async (content) => {
                    await window.relay.upsertMemory(activeId, content)
                    setMemory(await window.relay.listMemory(activeId))
                  }}
                />
              </div>
              {memory.map((item) => (
                <div key={item.id} className="memory-item">
                  <div>{item.content}</div>
                  <button
                    className="ghost"
                    onClick={async () => {
                      await window.relay.deleteMemory(item.id)
                      setMemory(await window.relay.listMemory(activeId))
                    }}
                  >
                    Remove
                  </button>
                </div>
              ))}
            </aside>
          )}
        </div>
      </div>

      {moreFor === 'chat' && activeId && (
        <div className="provider-menu" style={{ position: 'fixed', top: 52, right: 16, left: 'auto', bottom: 'auto' }}>
          <button
            onClick={async () => {
              const name = window.prompt('Rename chat', active?.name ?? '')
              if (name?.trim()) {
                await window.relay.renameGroup(activeId, name.trim())
                await refreshGroups(activeId)
              }
              setMoreFor(null)
            }}
          >
            Rename chat
          </button>
          <button
            onClick={async () => {
              await window.relay.deleteGroup(activeId)
              setMoreFor(null)
              setActiveId(null)
              await refreshGroups()
            }}
          >
            Delete chat
          </button>
        </div>
      )}

      {searchOpen && (
        <div className="modal-back" onClick={() => setSearchOpen(false)}>
          <div className="modal search-modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-head">
              <h2>Search chats</h2>
              <button className="icon-ghost" onClick={() => setSearchOpen(false)}>
                <IconClose />
              </button>
            </div>
            <input
              className="search"
              autoFocus
              placeholder="Search chats"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
            />
            <div className="import-list">
              {visibleGroups.map((group) => (
                <button
                  key={group.id}
                  className="import-chat"
                  onClick={() => {
                    setSearchOpen(false)
                    void loadGroup(group.id)
                  }}
                >
                  {group.name}
                </button>
              ))}
              {visibleGroups.length === 0 && <div className="muted">No chats found</div>}
            </div>
          </div>
        </div>
      )}

      {importOpen && (
        <div className="modal-back" onClick={() => setImportOpen(false)}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-head">
              <h2>{importProvider ? `Import from ${displayName(importProvider, importGrokBot)}` : 'Import a chat'}</h2>
              <button className="icon-ghost" onClick={() => setImportOpen(false)}>
                <IconClose />
              </button>
            </div>
            {!importProvider &&
              IMPORT_SOURCES.map((source) => (
                <button
                  key={source.key}
                  className="modal-row"
                  onClick={() => void openImport(source.provider, Boolean(source.grokBot))}
                >
                  <ProviderLogo id={source.provider} grokBot={source.grokBot} size={22} />
                  <div>
                    <strong>{source.label}</strong>
                    <div className="hint">{source.hint}</div>
                  </div>
                  <span className="chev">
                    <IconChevron dir="right" />
                  </span>
                </button>
              ))}
            {importProvider && (
              <>
                {importProvider !== 'grok' && (
                  <div className="tabs">
                    <button className={chatKind === 'chat' ? 'on' : ''} onClick={() => setChatKind('chat')}>
                      Chat
                    </button>
                    <button className={chatKind === 'code' ? 'on' : ''} onClick={() => setChatKind('code')}>
                      {importProvider === 'chatgpt' ? 'Codex' : 'Code'}
                    </button>
                  </div>
                )}
                <input
                  className="search"
                  placeholder="Search projects and chats"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  style={{ width: '100%', marginBottom: 8 }}
                />
                <div className="import-list">
                  {filteredChats.map((chat) => (
                    <button
                      key={chat.id}
                      className="import-chat"
                      onClick={async () => {
                        const group = await window.relay.importSidebarChat(importProvider, chat)
                        setImportOpen(false)
                        await refreshGroups(group.id)
                      }}
                    >
                      <div>{chat.title}</div>
                      {chat.project && <div className="muted">{chat.project}</div>}
                    </button>
                  ))}
                  {filteredChats.length === 0 && <div className="muted">No chats found</div>}
                </div>
              </>
            )}
            {!importProvider && (
              <button
                className="settings-item"
                onClick={async () => {
                  const result = await window.relay.importArchive()
                  setImportOpen(false)
                  await refreshGroups()
                  setError(result.imported ? '' : `Imported ${result.imported}, skipped ${result.skipped}`)
                }}
              >
                Import archive ZIP
              </button>
            )}
          </div>
        </div>
      )}

      {yourAisOpen && (
        <div className="modal-back" onClick={() => setYourAisOpen(false)}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-head">
              <h2>Your AIs</h2>
              <button className="icon-ghost" onClick={() => setYourAisOpen(false)}>
                <IconClose />
              </button>
            </div>
            {phone ? (
              remoteStatus.paired ? (
                <p className="muted">AI sessions stay on your paired computer. Status updates when the desktop is online.</p>
              ) : (
                <PairDesktopCard
                  compact
                  error={remoteStatus.error}
                  onPair={async (code) => {
                    await window.relayRemote?.pairWithCode(code)
                    setYourAisOpen(false)
                    await refreshGroups()
                  }}
                />
              )
            ) : (
              web && (
                <ExtensionSetupCard
                  compact
                  status={extensionStatus}
                  providers={statuses}
                  onSignIn={(provider) => {
                    setYourAisOpen(false)
                    void window.relay.showProvider(provider)
                  }}
                  onRefresh={() => {
                    void window.relayWeb?.refreshExtensionStatus().then(setExtensionStatus)
                    void window.relay.getProviderStatuses().then(setStatuses)
                  }}
                />
              )
            )}
            {YOUR_AI_ROWS.map((row) => {
              const status = statuses.find((item) => item.id === row.provider)?.status ?? 'unknown'
              const action = yourAiAction(status)
              return (
                <div key={row.key} className="modal-row ai-row">
                  <ProviderLogo id={row.provider} grokBot={row.grokBot} size={22} />
                  <div>
                    <strong>{row.label}</strong>
                    <div className="hint">{action === 'connected' ? 'Connected' : statusCopy(status, row.provider)}</div>
                  </div>
                  {action === 'connected' ? (
                    <div className="ai-actions">
                      <span className="connected-pill">Connected</span>
                      <button
                        type="button"
                        className="ghost compact"
                        onClick={async () => {
                          await window.relay.resetProviderSession(row.provider)
                          setStatuses(await window.relay.getProviderStatuses())
                        }}
                      >
                        Sign out
                      </button>
                      <button
                        type="button"
                        className="ghost compact"
                        onClick={async () => {
                          setYourAisOpen(false)
                          await window.relay.resetProviderSession(row.provider)
                          await window.relay.showProvider(row.provider)
                        }}
                      >
                        Reconnect
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      className="primary compact"
                      onClick={async () => {
                        setYourAisOpen(false)
                        await window.relay.showProvider(row.provider)
                      }}
                    >
                      {action === 'verify' ? 'Verify' : 'Sign in'}
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {inspecting && (
        <div className="signin-overlay">
          <div className="signin-sheet">
            <div className="signin-head">
              <div className="signin-brand">
                <RelayLogo size={22} />
                <div>
                  <h2>
                    {viewMode === 'inspect'
                      ? `Inspect ${PROVIDER_META[inspecting].label}`
                      : `Sign in to ${PROVIDER_META[inspecting].label}`}
                  </h2>
                  <p>
                    {viewMode === 'inspect'
                      ? 'Debug view of the live provider page.'
                      : 'Finish login or 2-step verification here. Relay will not interrupt this page.'}
                  </p>
                </div>
              </div>
              <div className="signin-actions">
                <button className="ghost" onClick={() => void window.relay.hideProvider()}>
                  Cancel
                </button>
                <button className="back-relay" onClick={() => void window.relay.hideProvider()}>
                  Done — Back to Relay
                </button>
              </div>
            </div>
            {web ? (
              <div className="signin-web">
                <p>
                  Finish login or verification in the {PROVIDER_META[inspecting].label} Chrome tab. Relay will refresh
                  automatically once the account is connected.
                </p>
                <button
                  className="primary"
                  onClick={() => void window.relayWeb?.focusProviderTab(inspecting)}
                >
                  Bring {PROVIDER_META[inspecting].label} tab to front
                </button>
              </div>
            ) : (
              <div className="signin-viewport" ref={signInViewportRef} />
            )}
          </div>
        </div>
      )}

      {toast && <div className="toast">{toast}</div>}

      {settingsOpen && settings && (
        <SettingsModal
          settings={settings}
          pane={settingsPane}
          primary={primary}
          members={members}
          statuses={statuses}
          web={web}
          phone={phone}
          extensionStatus={extensionStatus}
          remoteStatus={remoteStatus}
          onPane={setSettingsPane}
          onClose={() => setSettingsOpen(false)}
          onSave={saveSettings}
          onPrimary={async (provider) => {
            setPrimary(provider)
            if (activeId) await window.relay.setPrimary(activeId, provider)
          }}
          onMember={async (provider, enabled) => {
            if (!activeId) return
            setMembers((current) => ({ ...current, [provider]: enabled }))
            await window.relay.setMemberEnabled(activeId, provider, enabled)
          }}
          onImportArchive={async () => {
            const result = await window.relay.importArchive()
            await refreshGroups()
            setError(result.imported ? '' : `Imported ${result.imported}, skipped ${result.skipped}`)
          }}
        />
      )}
    </div>
  )
}

function statusLabel(status: AuthStatus): string {
  if (status === 'signed_in') return 'Signed in'
  if (status === 'verification_needed') return 'Verification needed'
  return 'Sign in'
}

function MemoryEditor({ onSave }: { onSave: (content: string) => Promise<void> }) {
  const [value, setValue] = useState('')
  return (
    <>
      <textarea value={value} onChange={(event) => setValue(event.target.value)} placeholder="Pin a fact for every AI" />
      <button
        className="primary"
        onClick={async () => {
          if (!value.trim()) return
          await onSave(value.trim())
          setValue('')
        }}
      >
        Pin
      </button>
    </>
  )
}

function SettingsModal({
  settings,
  pane,
  primary,
  members,
  statuses,
  web,
  phone,
  extensionStatus,
  remoteStatus,
  onPane,
  onClose,
  onSave,
  onPrimary,
  onMember,
  onImportArchive
}: {
  settings: AppSettings
  pane: SettingsPane
  primary: ProviderId
  members: Record<ProviderId, boolean>
  statuses: ProviderStatus[]
  web: boolean
  phone: boolean
  extensionStatus: ExtensionConnectionStatus
  remoteStatus: RemoteRelayStatus
  onPane: (pane: SettingsPane) => void
  onClose: () => void
  onSave: (patch: Partial<AppSettings>) => Promise<void>
  onPrimary: (provider: ProviderId) => Promise<void>
  onMember: (provider: ProviderId, enabled: boolean) => Promise<void>
  onImportArchive: () => Promise<void>
}) {
  const [selectorsUrl, setSelectorsUrl] = useState(settings.selectorsUrl)
  const [maxAutoHops, setMaxAutoHops] = useState(settings.maxAutoHops)
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" onClick={(event) => event.stopPropagation()}>
        <div className="modal-head">
          <h2>{pane === 'root' ? 'Settings' : paneTitle(pane)}</h2>
          <button className="icon-ghost" onClick={onClose}>
            <IconClose />
          </button>
        </div>
        {pane === 'root' && (
          <>
            <button className="settings-item" onClick={() => void onSave({ lightTheme: !settings.lightTheme })}>
              <IconSun />
              Use light theme
              <span className={`toggle ${settings.lightTheme ? 'on' : ''}`}>
                <i />
              </span>
            </button>
            <button className="settings-item" onClick={() => onPane('models')}>
              <IconSliders />
              Model settings
            </button>
            <button className="settings-item" onClick={() => onPane('routing')}>
              <IconRoute />
              Routing rules
            </button>
            <button className="settings-item" onClick={() => onPane('desktop')}>
              <IconDesktop />
              {web ? 'Chrome extension' : 'Desktop runs'}
            </button>
            {web && !phone && (
              <button className="settings-item" onClick={() => onPane('extension')}>
                <IconLink />
                Extension status
                <span className="muted"> · {extensionStatus.connected ? 'Connected' : 'Not detected'}</span>
              </button>
            )}
            <button className="settings-item" onClick={() => onPane('phone')}>
              <IconDesktop />
              {phone ? 'Pair Desktop' : 'Connect Phone'}
              <span className="muted">
                {' '}
                · {phone ? (remoteStatus.paired ? (remoteStatus.hostOnline ? 'Desktop online' : 'Desktop offline') : 'Not paired') : remoteStatus.hosting ? 'On' : 'Off'}
              </span>
            </button>
            <div className="settings-split" />
            <button className="settings-item" onClick={() => onPane('backups')}>
              <IconChevron dir="right" />
              Backups
            </button>
            <button className="settings-item" onClick={() => onPane('help')}>
              <IconChevron dir="right" />
              Help & checks
            </button>
          </>
        )}
        {pane === 'models' && (
          <>
            <label className="field">
              Primary AI
              <select value={primary} onChange={(event) => void onPrimary(event.target.value as ProviderId)}>
                {PROVIDERS.map((id) => (
                  <option key={id} value={id}>
                    {displayName(id, id === 'grok')}
                  </option>
                ))}
              </select>
            </label>
            {PROVIDERS.map((id) => (
              <button key={id} className="settings-item" onClick={() => void onMember(id, !members[id])}>
                <ProviderLogo id={id} grokBot={id === 'grok'} size={18} />
                {displayName(id, id === 'grok')} replies
                <span className={`toggle ${members[id] ? 'on' : ''}`}>
                  <i />
                </span>
              </button>
            ))}
            <button className="ghost" onClick={() => onPane('root')}>
              Back
            </button>
          </>
        )}
        {pane === 'routing' && (
          <>
            <label className="field">
              Max auto hops
              <input
                type="number"
                min={0}
                max={8}
                value={maxAutoHops}
                onChange={(event) => setMaxAutoHops(Number(event.target.value))}
              />
            </label>
            <button
              className="primary"
              onClick={async () => {
                await onSave({ maxAutoHops })
                onPane('root')
              }}
            >
              Save
            </button>
          </>
        )}
        {pane === 'desktop' && (
          <>
            <p className="muted">
              {web
                ? 'Relay uses the ChatGPT, Claude, and Grok sessions already signed in to Chrome. No extra API keys or inference fees.'
                : 'Relay keeps ChatGPT, Claude, and Grok in persistent desktop views on this computer.'}
            </p>
            <button className="ghost" onClick={() => onPane('root')}>
              Back
            </button>
          </>
        )}
        {pane === 'phone' && (
          <>
            {phone ? (
              remoteStatus.paired ? (
                <>
                  <p className="muted">
                    {remoteStatus.hostOnline
                      ? 'Desktop online. Prompts run on your paired computer.'
                      : 'Desktop offline — open Relay on your Mac or Chrome to send. Past chats stay available here.'}
                  </p>
                  <button className="ghost" onClick={() => void window.relayRemote?.unpair()}>
                    Unpair
                  </button>
                </>
              ) : (
                <PairDesktopCard
                  compact
                  error={remoteStatus.error}
                  onPair={async (code) => {
                    await window.relayRemote?.pairWithCode(code)
                  }}
                />
              )
            ) : (
              <ConnectPhoneCard
                compact
                status={remoteStatus}
                onStart={async (serverUrl) => {
                  await window.relayRemote?.startHost(serverUrl)
                }}
                onStop={async () => {
                  await window.relayRemote?.stopHost()
                }}
                onRefresh={async () => {
                  await window.relayRemote?.refreshPairingCode()
                }}
              />
            )}
            <button className="ghost" onClick={() => onPane('root')}>
              Back
            </button>
          </>
        )}
        {pane === 'extension' && (
          <>
            <ExtensionSetupCard
              compact
              status={extensionStatus}
              providers={statuses}
              onSignIn={(provider) => void window.relay.showProvider(provider)}
              onRefresh={() => {
                void window.relayWeb?.refreshExtensionStatus()
                void window.relay.getProviderStatuses()
              }}
            />
            <button className="ghost" onClick={() => onPane('root')}>
              Back
            </button>
          </>
        )}
        {pane === 'backups' && (
          <>
            <p className="muted">
              {web
                ? 'Chats stay in this browser. Import an official ChatGPT or Claude export ZIP to restore history.'
                : 'Chats stay in the local SQLite database. Import an official ChatGPT or Claude export ZIP to restore history.'}
            </p>
            <button className="primary" onClick={() => void onImportArchive()}>
              Import archive ZIP
            </button>
            <div style={{ height: 8 }} />
            <button className="ghost" onClick={() => onPane('root')}>
              Back
            </button>
          </>
        )}
        {pane === 'help' && (
          <>
            <label className="field">
              Remote selectors.json URL
              <input value={selectorsUrl} onChange={(event) => setSelectorsUrl(event.target.value)} />
            </label>
            <button
              className="primary"
              onClick={async () => {
                await onSave({ selectorsUrl })
              }}
            >
              Save selectors URL
            </button>
            <div className="settings-split" />
            {PROVIDERS.map((id) => (
              <button key={id} className="settings-item" onClick={() => void window.relay.resetProviderSession(id)}>
                Reset {PROVIDER_META[id].label} session
                <span className="muted"> · {statusLabel(statuses.find((item) => item.id === id)?.status ?? 'unknown')}</span>
              </button>
            ))}
            <button className="ghost" onClick={() => onPane('root')}>
              Back
            </button>
          </>
        )}
      </div>
    </div>
  )
}

function paneTitle(pane: SettingsPane): string {
  if (pane === 'models') return 'Model settings'
  if (pane === 'routing') return 'Routing rules'
  if (pane === 'desktop') return 'Desktop runs'
  if (pane === 'extension') return 'Chrome extension'
  if (pane === 'phone') return 'Phone remote relay'
  if (pane === 'backups') return 'Backups'
  return 'Help & checks'
}

function Onboarding({ onDone }: { onDone: () => Promise<void> }) {
  const [step, setStep] = useState(0)
  const pages = [
    {
      title: (
        <>
          One group chat
          <br />
          for your AIs.
        </>
      ),
      body: 'Read replies together or compare them side by side.',
      cta: 'Get started'
    },
    {
      title: (
        <>
          Your accounts,
          <br />
          no extra API bill.
        </>
      ),
      body: 'Sign in once. Relay uses the sessions already on this computer.',
      cta: 'Continue'
    },
    {
      title: (
        <>
          Bring old chats
          <br />
          with you.
        </>
      ),
      body: 'Import a ChatGPT, Claude, or Grok thread and keep going in Relay.',
      cta: 'Continue'
    },
    {
      title: (
        <>
          Hand work across
          <br />
          the group.
        </>
      ),
      body: 'Mention an AI or hand off a reply so the next model can continue.',
      cta: 'Start chatting'
    }
  ]
  const page = pages[step]
  return (
    <div className="onboard">
      <div className="onboard-card">
        <div className="onboard-top">
          <div className="onboard-brand">
            <RelayLogo size={22} />
            Relay
          </div>
          <button className="skip" onClick={() => void onDone()}>
            Skip
          </button>
        </div>
        <div className="progress">
          {pages.map((_, index) => (
            <i key={index} className={index <= step ? 'on' : ''} />
          ))}
        </div>
        <div className="orbit">
          <div className="center">
            <RelayMark size={56} />
          </div>
          <div className="sat bot">
            <ProviderLogo id="grok" grokBot size={24} />
          </div>
          <div className="sat gpt">
            <ProviderLogo id="chatgpt" size={24} />
          </div>
          <div className="sat claude">
            <ProviderLogo id="claude" size={24} />
          </div>
        </div>
        <h1>{page.title}</h1>
        <p>{page.body}</p>
        <button
          className="onboard-cta"
          onClick={() => {
            if (step < pages.length - 1) setStep(step + 1)
            else void onDone()
          }}
        >
          {page.cta}
        </button>
      </div>
    </div>
  )
}
