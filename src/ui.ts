import type { AuthStatus, ProviderId } from '../shared/types'

export type UiProviderId = ProviderId | 'grokbot'

export const PROVIDER_ROLE: Record<ProviderId, string> = {
  chatgpt: 'Writing',
  claude: 'Coding',
  grok: 'Research'
}

export const PROVIDER_IMPORT_HINT: Record<ProviderId, string> = {
  chatgpt: 'Chat · Codex',
  claude: 'Chat · Code',
  grok: 'Chat'
}

export function displayName(provider: ProviderId, grokBot = false): string {
  if (provider === 'chatgpt') return 'ChatGPT'
  if (provider === 'claude') return 'Claude'
  return grokBot ? 'Grok Bot' : 'Grok'
}

export function statusCopy(status: AuthStatus, provider: ProviderId): string {
  if (status === 'signed_in') return 'Connected'
  if (status === 'verification_needed') return 'Verification needed'
  if (provider === 'chatgpt') return 'Import only · Set up replies'
  if (provider === 'claude') return 'Import only'
  return 'Not connected'
}

export function yourAiAction(status: AuthStatus): 'connected' | 'verify' | 'signin' {
  if (status === 'signed_in') return 'connected'
  if (status === 'verification_needed') return 'verify'
  return 'signin'
}

export function providerFromSignInError(error: string): ProviderId | null {
  const text = error.toLowerCase()
  if (text.includes('chatgpt')) return 'chatgpt'
  if (text.includes('claude')) return 'claude'
  if (text.includes('grok')) return 'grok'
  return null
}

export const IMPORT_SOURCES: Array<{
  key: string
  provider: ProviderId
  grokBot?: boolean
  label: string
  hint: string
}> = [
  { key: 'grokbot', provider: 'grok', grokBot: true, label: 'Grok Bot', hint: 'Chat' },
  { key: 'chatgpt', provider: 'chatgpt', label: 'ChatGPT', hint: 'Chat · Codex' },
  { key: 'claude', provider: 'claude', label: 'Claude', hint: 'Chat · Code' },
  { key: 'grok', provider: 'grok', label: 'Grok', hint: 'Chat' }
]

export const YOUR_AI_ROWS: Array<{
  key: string
  provider: ProviderId
  grokBot?: boolean
  label: string
}> = [
  { key: 'grokbot', provider: 'grok', grokBot: true, label: 'Grok Bot' },
  { key: 'chatgpt', provider: 'chatgpt', label: 'ChatGPT' },
  { key: 'claude', provider: 'claude', label: 'Claude' },
  { key: 'grok', provider: 'grok', label: 'Grok' }
]
