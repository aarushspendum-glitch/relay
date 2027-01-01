import type { AuthStatus, ChatKind, HistoryTurn, ProviderId, SidebarChat } from '../../shared/types'

export interface SelectorSet {
  composer: string[]
  send: string[]
  stop: string[]
  userMessage: string[]
  assistantMessage: string[]
  sidebarChat: string[]
  sidebarProject: string[]
  login: string[]
  verification: string[]
}

export type SelectorCatalog = Record<ProviderId, SelectorSet>

export interface ProviderAdapter {
  id: ProviderId
  origin: string
  homeUrl: string
  detectAuth: () => Promise<AuthStatus>
  listSidebarChats: () => Promise<SidebarChat[]>
  readVisibleHistory: () => Promise<HistoryTurn[]>
  openThread: (url: string) => Promise<void>
  sendPrompt: (text: string) => Promise<void>
  currentUrl: () => string
}

export interface SidebarRawItem {
  title: string
  href: string
  kind?: ChatKind
  project?: string | null
}
