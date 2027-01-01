import { useEffect, useMemo, useRef, useState } from 'react'
import { PROVIDERS, type AppSettings, type AuthStatus, type Group, type MemoryItem, type Message, type ProviderId, type ProviderStatus, type SidebarChat } from '../shared/types'
import { PROVIDER_META } from '../shared/providers'
import { Markdown } from './components/Markdown'
import { ProviderLogo, RelayLogo } from './components/Logos'

const STATUS_LABEL: Record<AuthStatus, string> = {
  signed_in: 'Signed in',
  signed_out: 'Sign in',
  verification_needed: 'Verification needed',
  unknown: 'Sign in'
}

const MENTION_OPTIONS = [
  { token: '@chatgpt', label: 'ChatGPT', id: 'chatgpt' as const },
  { token: '@claude', label: 'Claude', id: 'claude' as const },
  { token: '@grok', label: 'Grok', id: 'grok' as const }
]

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
  const [memoryOpen, setMemoryOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settings, setSettings] = useState<AppSettings | null>(null)
  const [importProvider, setImportProvider] = useState<ProviderId | null>(null)
  const [sidebarChats, setSidebarChats] = useState<SidebarChat[]>([])
  const [chatKind, setChatKind] = useState<'chat' | 'code'>('chat')
  const [query, setQuery] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [mention, setMention] = useState<string | null>(null)
  const threadRef = useRef<HTMLDivElement>(null)

  const active = groups.find((group) => group.id === activeId) ?? null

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
    const offInspect = window.relay.onInspecting(setInspecting)
    const offChanged = window.relay.onMessagesChanged((groupId) => {
      void loadGroup(groupId)
    })
    const offChunk = window.relay.onChunk((event) => {
      setMessages((current) =>
        current.map((message) => (message.id === event.messageId ? { ...message, content: event.text } : message))
      )
    })
    const offError = window.relay.onError((event) => setError(event.error))
    return () => {
      offStatus()
      offInspect()
      offChanged()
      offChunk()
      offError()
    }
  }, [])

  useEffect(() => {
    threadRef.current?.scrollTo({ top: threadRef.current.scrollHeight })
  }, [messages])

  const filteredChats = useMemo(() => {
    return sidebarChats.filter((chat) => {
      if (importProvider !== 'grok' && chat.kind !== chatKind) return false
      const hay = `${chat.title} ${chat.project ?? ''}`.toLowerCase()
      return hay.includes(query.toLowerCase())
    })
  }, [sidebarChats, chatKind, query, importProvider])

  const mentionChoices = MENTION_OPTIONS.filter((option) =>
    mention === null ? false : option.token.slice(1).startsWith(mention) || option.label.toLowerCase().startsWith(mention)
  )

  async function send() {
    if (!activeId || !draft.trim() || busy) return
    const text = draft.trim()
    setDraft('')
    setBusy(true)
    setError('')
    try {
      await window.relay.sendMessage(activeId, text)
      await loadGroup(activeId)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  async function openImport(provider: ProviderId) {
    setImportProvider(provider)
    setQuery('')
    setChatKind('chat')
    const status = statuses.find((item) => item.id === provider)?.status
    if (status !== 'signed_in') {
      await window.relay.showProvider(provider)
      return
    }
    setSidebarChats(await window.relay.listSidebarChats(provider))
  }

  if (!settings) return null

  const mac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent)

  return (
    <div className={`app ${inspecting ? 'inspecting' : ''} ${mac ? 'mac' : ''}`}>
      {!settings.onboardingComplete && (
        <Onboarding
          onDone={async () => {
            const next = await window.relay.updateSettings({ onboardingComplete: true })
            setSettings(next)
          }}
          onConnect={async (provider) => {
            const next = await window.relay.updateSettings({ onboardingComplete: true })
            setSettings(next)
            await window.relay.showProvider(provider)
          }}
        />
      )}

      <div className="inspect-bar">
        <div className="side-brand" style={{ padding: 0 }}>
          <RelayLogo />
          <strong>Relay</strong>
        </div>
        {inspecting && (
          <button className="primary" onClick={() => void window.relay.hideProvider()}>
            Back to Relay
          </button>
        )}
        <div className="spacer" />
        {inspecting && (
          <span className="muted">
            {PROVIDER_META[inspecting].label} · {STATUS_LABEL[statuses.find((item) => item.id === inspecting)?.status ?? 'unknown']}
          </span>
        )}
      </div>

      <aside className="sidebar">
        <div className="side-brand">
          <RelayLogo />
          <strong>Relay</strong>
        </div>
        <button
          className="new-group"
          onClick={async () => {
            const group = await window.relay.createGroup('New group')
            await refreshGroups(group.id)
          }}
        >
          New group
        </button>
        <div className="side-label">Groups</div>
        <div className="group-list">
          {groups.map((group) => (
            <button
              key={group.id}
              className={`group-item ${group.id === activeId ? 'active' : ''}`}
              onClick={() => void loadGroup(group.id)}
            >
              {group.name}
            </button>
          ))}
        </div>
        <div className="side-label">Providers</div>
        <div className="provider-list">
          {PROVIDERS.map((id) => {
            const status = statuses.find((item) => item.id === id)?.status ?? 'unknown'
            return (
              <button key={id} className={`provider-card ${status}`} onClick={() => void openImport(id)}>
                <ProviderLogo id={id} size={28} />
                <div className="meta">
                  <strong>{PROVIDER_META[id].label}</strong>
                  <div className="status">{STATUS_LABEL[status]}</div>
                </div>
                <i className={`dot ${status}`} />
              </button>
            )
          })}
        </div>
        {importProvider && (
          <div className="import-panel">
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
            />
            <div className="chat-list">
              {filteredChats.map((chat) => (
                <button
                  key={chat.id}
                  className="chat-item"
                  onClick={async () => {
                    const group = await window.relay.importSidebarChat(importProvider, chat)
                    await refreshGroups(group.id)
                  }}
                >
                  <div>{chat.title}</div>
                  {chat.project && <div className="muted">{chat.project}</div>}
                </button>
              ))}
              {filteredChats.length === 0 && <div className="muted">No chats found</div>}
            </div>
          </div>
        )}
        <div className="side-foot">
          <button
            className="side-link"
            onClick={async () => {
              const result = await window.relay.importArchive()
              await refreshGroups()
              setError(result.imported ? '' : `Imported ${result.imported}, skipped ${result.skipped}`)
            }}
          >
            Import archive ZIP
          </button>
          <button className="side-link" onClick={() => setSettingsOpen(true)}>
            Settings
          </button>
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <div className="chat-title">{active?.name ?? 'Relay'}</div>
          <div className="pills">
            {PROVIDERS.map((id) => {
              const status = statuses.find((item) => item.id === id)?.status ?? 'unknown'
              return (
                <button key={id} className={`pill ${status}`} onClick={() => void window.relay.showProvider(id)}>
                  <ProviderLogo id={id} />
                  <strong>{PROVIDER_META[id].label}</strong>
                  <span>{STATUS_LABEL[status]}</span>
                </button>
              )
            })}
          </div>
          <div className="spacer" />
          <button className="ghost" onClick={() => setMemoryOpen((value) => !value)}>
            Memory
          </button>
          <button className="ghost" onClick={() => setSettingsOpen(true)}>
            Settings
          </button>
        </header>

        <div className="body">
          <main className="chat">
            <div className="chat-head">
              <label className="primary-select">
                Primary
                <select
                  value={primary}
                  onChange={async (event) => {
                    const provider = event.target.value as ProviderId
                    setPrimary(provider)
                    if (activeId) await window.relay.setPrimary(activeId, provider)
                  }}
                >
                  {PROVIDERS.map((id) => (
                    <option key={id} value={id}>
                      {PROVIDER_META[id].label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="members">
                {PROVIDERS.map((id) => (
                  <button
                    key={id}
                    className={`member ${members[id] ? '' : 'off'}`}
                    onClick={async () => {
                      if (!activeId) return
                      const enabled = !members[id]
                      setMembers((current) => ({ ...current, [id]: enabled }))
                      await window.relay.setMemberEnabled(activeId, id, enabled)
                    }}
                  >
                    <ProviderLogo id={id} size={16} />
                    {PROVIDER_META[id].short}
                  </button>
                ))}
              </div>
            </div>
            {error && <div className="error">{error}</div>}
            <div className="thread" ref={threadRef}>
              {messages.length === 0 && (
                <div className="empty">
                  <h2>How can Relay help?</h2>
                  Ask {PROVIDER_META[primary].label}, or tag @chatgpt @claude @grok.
                </div>
              )}
              {messages.map((message) => {
                const provider = message.provider ?? 'chatgpt'
                return (
                  <article key={message.id} className={`turn ${message.role === 'user' ? 'user' : 'assistant'}`}>
                    {message.role !== 'user' && (
                      <div className="avatar">
                        <ProviderLogo id={provider} size={32} />
                      </div>
                    )}
                    <div className={`bubble ${message.role === 'user' ? 'user' : `assistant ${provider}`}`}>
                      {message.role !== 'user' && <div className="who">{PROVIDER_META[provider].label}</div>}
                      {message.content ? <Markdown text={message.content} /> : <div className="typing">Working…</div>}
                    </div>
                  </article>
                )
              })}
            </div>
            <div className="composer-wrap">
              <p className="route">
                {draft.includes('@')
                  ? 'Tagged AIs reply in order'
                  : `${PROVIDER_META[primary].label} replies unless you tag someone`}
              </p>
              {mention !== null && mentionChoices.length > 0 && (
                <div className="mentions">
                  {mentionChoices.map((option) => (
                    <button
                      key={option.token}
                      onClick={() => {
                        setDraft((current) => current.replace(/@([a-zA-Z]*)$/, `${option.token} `))
                        setMention(null)
                      }}
                    >
                      <ProviderLogo id={option.id} /> {option.label}
                    </button>
                  ))}
                </div>
              )}
              <div className="composer">
                <textarea
                  value={draft}
                  placeholder={`Message ${PROVIDER_META[primary].label}`}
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
                <button className="send" onClick={() => void send()} disabled={busy} aria-label="Send">
                  ↑
                </button>
              </div>
            </div>
          </main>

          {memoryOpen && activeId && (
            <aside className="memory">
              <div className="side-head">
                <h2>Shared memory</h2>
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

      {settingsOpen && settings && (
        <SettingsModal
          settings={settings}
          statuses={statuses}
          onClose={() => setSettingsOpen(false)}
          onSave={async (patch) => {
            setSettings(await window.relay.updateSettings(patch))
          }}
        />
      )}
    </div>
  )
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
  statuses,
  onClose,
  onSave
}: {
  settings: AppSettings
  statuses: ProviderStatus[]
  onClose: () => void
  onSave: (patch: Partial<AppSettings>) => Promise<void>
}) {
  const [selectorsUrl, setSelectorsUrl] = useState(settings.selectorsUrl)
  const [maxAutoHops, setMaxAutoHops] = useState(settings.maxAutoHops)
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" onClick={(event) => event.stopPropagation()}>
        <h2>Settings</h2>
        <label className="field">
          Remote selectors.json URL
          <input value={selectorsUrl} onChange={(event) => setSelectorsUrl(event.target.value)} />
        </label>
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
        <div className="reset-list">
          {PROVIDERS.map((id) => (
            <button key={id} className="ghost" onClick={() => void window.relay.resetProviderSession(id)}>
              Reset {PROVIDER_META[id].label} session
              <span className="muted"> · {STATUS_LABEL[statuses.find((item) => item.id === id)?.status ?? 'unknown']}</span>
            </button>
          ))}
        </div>
        <div className="row">
          <button className="ghost" onClick={onClose}>
            Close
          </button>
          <button
            className="primary"
            onClick={async () => {
              await onSave({ selectorsUrl, maxAutoHops })
              onClose()
            }}
          >
            Save
          </button>
        </div>
      </div>
    </div>
  )
}

function Onboarding({
  onDone,
  onConnect
}: {
  onDone: () => Promise<void>
  onConnect: (provider: ProviderId) => Promise<void>
}) {
  const [step, setStep] = useState(0)
  const pages = [
    { title: 'One group chat for every AI', body: 'ChatGPT, Claude, and Grok share the same thread, so nobody loses the plot.' },
    { title: 'Your accounts, no extra API bill', body: 'Sign in once. Relay uses the sessions already on this computer.' },
    { title: 'Bring old chats with you', body: 'Open a provider, pick a Chat or Code thread, and keep going in Relay.' }
  ]
  if (step < pages.length) {
    const page = pages[step]
    return (
      <div className="onboard">
        <div className="onboard-card">
          <RelayLogo size={42} />
          <h1>{page.title}</h1>
          <p>{page.body}</p>
          <div className="dots">
            {pages.map((_, index) => (
              <i key={index} className={index === step ? 'on' : ''} />
            ))}
          </div>
          <button className="primary" onClick={() => setStep(step + 1)}>
            Continue
          </button>
        </div>
      </div>
    )
  }
  return (
    <div className="onboard">
      <div className="onboard-card">
        <RelayLogo size={42} />
        <h1>Connect your AIs</h1>
        <p>Sign in with ChatGPT, Claude, or Grok. Then import a chat or start a new group.</p>
        <div className="connect-row">
          {PROVIDERS.map((id) => (
            <button key={id} className="ghost" onClick={() => void onConnect(id)}>
              <ProviderLogo id={id} /> {PROVIDER_META[id].label}
            </button>
          ))}
        </div>
        <button className="primary" onClick={() => void onDone()}>
          Start chatting
        </button>
      </div>
    </div>
  )
}
