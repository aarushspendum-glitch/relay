import type { AuthStatus, ProviderId } from './types'
import type { BridgeHostKind, BridgeHostRegistration, BridgePresence } from './bridge-protocol'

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

export interface RemoteRelayStatus {
  role: 'host' | 'client' | 'idle'
  paired: boolean
  hosting: boolean
  hostOnline: boolean
  hostKind: BridgeHostKind | null
  pairingCode: string | null
  pairingUrl: string | null
  expiresAt: number | null
  serverUrl: string
  error: string | null
}

export interface RelayWebApi {
  isWeb: true
  extensionDownloadUrl: string
  getExtensionStatus: () => Promise<ExtensionConnectionStatus>
  refreshExtensionStatus: () => Promise<ExtensionConnectionStatus>
  onExtensionStatus: (cb: (status: ExtensionConnectionStatus) => void) => () => void
  focusProviderTab: (provider: ProviderId) => Promise<void>
}

export interface RelayRemoteApi {
  getStatus: () => RemoteRelayStatus
  onStatus: (cb: (status: RemoteRelayStatus) => void) => () => void
  startHost: (serverUrl?: string) => Promise<BridgeHostRegistration>
  stopHost: () => Promise<void>
  refreshPairingCode: () => Promise<BridgeHostRegistration>
  pairWithCode: (code: string, serverUrl?: string) => Promise<void>
  unpair: () => Promise<void>
  setServerUrl: (serverUrl: string) => void
}

export type { BridgePresence }
