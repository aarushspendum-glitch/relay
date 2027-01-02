export const PROVIDERS = ['chatgpt', 'claude', 'grok'] as const
export type ProviderId = (typeof PROVIDERS)[number]

export type AuthStatus = 'signed_in' | 'signed_out' | 'verification_needed' | 'unknown'

export type ChatKind = 'chat' | 'code'

export type MessageRole = 'user' | 'assistant' | 'system'

export type MessageSource = 'relay' | 'import' | 'native'

export interface Group {
  id: string
  name: string
  primaryProvider: ProviderId
  createdAt: number
  updatedAt: number
}

export interface GroupMember {
  groupId: string
  provider: ProviderId
  enabled: boolean
}

export interface GroupBinding {
  groupId: string
  provider: ProviderId
  threadUrl: string | null
  threadTitle: string | null
  lastSyncedMessageId: string | null
  enabled: boolean
}

export interface Message {
  id: string
  groupId: string
  role: MessageRole
  provider: ProviderId | null
  content: string
  createdAt: number
  source: MessageSource
  externalId: string | null
}

export interface MemoryItem {
  id: string
  groupId: string
  content: string
  pinned: boolean
  updatedAt: number
}

export interface SidebarChat {
  id: string
  title: string
  url: string
  kind: ChatKind
  project: string | null
}

export interface HistoryTurn {
  role: 'user' | 'assistant'
  content: string
  externalId?: string
}

export interface ProviderStatus {
  id: ProviderId
  status: AuthStatus
  url: string
}

export interface ImportedConversation {
  provider: ProviderId
  externalId: string
  title: string
  kind: ChatKind
  project: string | null
  messages: HistoryTurn[]
  fingerprint: string
}

export interface AppSettings {
  selectorsUrl: string
  maxAutoHops: number
  onboardingComplete: boolean
  lightTheme: boolean
}

export interface StreamChunkEvent {
  groupId: string
  provider: ProviderId
  messageId: string
  text: string
}

export interface StreamCompleteEvent {
  groupId: string
  provider: ProviderId
  messageId: string
  text: string
}

export interface StreamErrorEvent {
  groupId: string
  provider: ProviderId
  messageId: string
  error: string
}

export type ProviderViewMode = 'signin' | 'inspect'

export interface ProviderViewState {
  provider: ProviderId | null
  mode: ProviderViewMode | null
}

export interface SignInViewport {
  x: number
  y: number
  width: number
  height: number
}

export interface ToastEvent {
  message: string
}

export interface RelayApi {
  platform: string
  listGroups: () => Promise<Group[]>
  createGroup: (name?: string) => Promise<Group>
  renameGroup: (id: string, name: string) => Promise<void>
  deleteGroup: (id: string) => Promise<void>
  getGroupState: (id: string) => Promise<{
    group: Group
    members: GroupMember[]
    bindings: GroupBinding[]
    messages: Message[]
    memory: MemoryItem[]
  }>
  setPrimary: (groupId: string, provider: ProviderId) => Promise<void>
  setMemberEnabled: (groupId: string, provider: ProviderId, enabled: boolean) => Promise<void>
  sendMessage: (groupId: string, content: string) => Promise<void>
  listMemory: (groupId: string) => Promise<MemoryItem[]>
  upsertMemory: (groupId: string, content: string, id?: string) => Promise<MemoryItem>
  deleteMemory: (id: string) => Promise<void>
  getProviderStatuses: () => Promise<ProviderStatus[]>
  showProvider: (provider: ProviderId) => Promise<void>
  inspectProvider: (provider: ProviderId) => Promise<void>
  hideProvider: () => Promise<void>
  reportSignInViewport: (rect: SignInViewport) => Promise<void>
  listSidebarChats: (provider: ProviderId) => Promise<SidebarChat[]>
  importSidebarChat: (provider: ProviderId, chat: SidebarChat, groupId?: string) => Promise<Group>
  importArchive: () => Promise<{ imported: number; skipped: number }>
  getSettings: () => Promise<AppSettings>
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>
  resetProviderSession: (provider: ProviderId) => Promise<void>
  onProviderStatus: (cb: (statuses: ProviderStatus[]) => void) => () => void
  onChunk: (cb: (event: StreamChunkEvent) => void) => () => void
  onComplete: (cb: (event: StreamCompleteEvent) => void) => () => void
  onError: (cb: (event: StreamErrorEvent) => void) => () => void
  onMessagesChanged: (cb: (groupId: string) => void) => () => void
  onInspecting: (cb: (state: ProviderViewState) => void) => () => void
  onToast: (cb: (event: ToastEvent) => void) => () => void
}
