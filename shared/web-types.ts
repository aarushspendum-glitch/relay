import type { AuthStatus, ProviderId } from './types'

export interface ExtensionConnectionStatus {
  connected: boolean
  version: number | null
  error: string | null
}

export interface ProviderTabState {
  provider: ProviderId
  tabId: number | null
  url: string
  status: AuthStatus
}

export interface RelayWebApi {
  isWeb: true
  extensionDownloadUrl: string
  getExtensionStatus: () => Promise<ExtensionConnectionStatus>
  refreshExtensionStatus: () => Promise<ExtensionConnectionStatus>
  onExtensionStatus: (cb: (status: ExtensionConnectionStatus) => void) => () => void
  focusProviderTab: (provider: ProviderId) => Promise<void>
}
