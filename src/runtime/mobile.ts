import {
  desktopOfflineMessage,
  desktopOnlineLabel,
  pairDesktopLabel
} from '../../shared/bridge-protocol'

export const MOBILE_BREAKPOINT = 768

export type BridgeUiMode = 'phone' | 'desktop-web' | 'electron'

export interface BridgeUiState {
  mode: BridgeUiMode
  paired: boolean
  hostOnline: boolean
  extensionConnected: boolean
  hosting: boolean
}

export function isPhoneUserAgent(userAgent: string): boolean {
  return /iPhone|iPod|iPad|Android/i.test(userAgent)
}

export function isMobileViewport(width: number): boolean {
  return width < MOBILE_BREAKPOINT
}

export function isPhoneBrowser(
  userAgent = typeof navigator === 'undefined' ? '' : navigator.userAgent,
  width = typeof window === 'undefined' ? 1024 : window.innerWidth
): boolean {
  if (isPhoneUserAgent(userAgent)) return true
  return isMobileViewport(width) && /Mobile|Tablet/i.test(userAgent)
}

export function connectionPillLabel(
  state: Pick<BridgeUiState, 'paired' | 'hostOnline' | 'mode' | 'hosting'>
): string {
  if (state.mode === 'phone') {
    if (state.paired && state.hostOnline) return desktopOnlineLabel()
    if (state.paired) return 'Desktop offline'
    return pairDesktopLabel()
  }
  if (state.hosting && state.paired) return 'Phone connected'
  if (state.hosting) return 'Phone ready'
  return 'Connect Phone'
}

export function connectionPillTone(
  state: Pick<BridgeUiState, 'paired' | 'hostOnline' | 'hosting' | 'mode'>
): 'on' | 'off' | 'idle' {
  if (state.mode === 'phone') {
    if (state.paired && state.hostOnline) return 'on'
    if (state.paired) return 'off'
    return 'idle'
  }
  return state.hosting ? 'on' : 'idle'
}

export function shouldShowExtensionBanner(state: BridgeUiState): boolean {
  return state.mode === 'desktop-web' && !state.extensionConnected && !state.paired
}

export function shouldShowPairCard(state: BridgeUiState): boolean {
  return state.mode === 'phone' && !state.paired
}

export function shouldShowConnectPhone(state: BridgeUiState): boolean {
  if (state.mode === 'phone') return false
  if (state.mode === 'electron') return true
  return state.extensionConnected || state.hosting
}

export function sendBlockedReason(state: Pick<BridgeUiState, 'mode' | 'paired' | 'hostOnline'>): string | null {
  if (state.mode !== 'phone') return null
  if (!state.paired) return 'Pair with your computer to send prompts'
  if (!state.hostOnline) return desktopOfflineMessage()
  return null
}

export function canBrowseOffline(state: Pick<BridgeUiState, 'mode' | 'paired'>): boolean {
  return state.mode === 'phone' && state.paired
}
