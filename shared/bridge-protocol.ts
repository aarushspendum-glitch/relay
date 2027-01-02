export const BRIDGE_PROTOCOL_VERSION = 1
export const PAIRING_CODE_LENGTH = 6
export const PAIRING_CODE_TTL_MS = 10 * 60 * 1000
export const HOST_HEARTBEAT_MS = 15_000
export const HOST_OFFLINE_MS = 45_000
export const PAIRING_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

export const BRIDGE_METHODS = [
  'listGroups',
  'createGroup',
  'renameGroup',
  'deleteGroup',
  'getGroupState',
  'setPrimary',
  'setMemberEnabled',
  'sendMessage',
  'listMemory',
  'upsertMemory',
  'deleteMemory',
  'getProviderStatuses',
  'listSidebarChats',
  'importSidebarChat',
  'getSettings',
  'updateSettings',
  'snapshot'
] as const

export type BridgeMethod = (typeof BRIDGE_METHODS)[number]

export type BridgeRole = 'host' | 'client'

export type BridgeHostKind = 'chrome-extension' | 'electron' | 'web'

export interface BridgeHostRegistration {
  roomId: string
  hostToken: string
  pairingCode: string
  pairingUrl: string
  expiresAt: number
}

export interface BridgePairResult {
  roomId: string
  clientToken: string
  hostOnline: boolean
  hostKind: BridgeHostKind | null
}

export interface BridgePresence {
  hostOnline: boolean
  hostKind: BridgeHostKind | null
  paired: boolean
  pairingCode: string | null
  pairingUrl: string | null
  expiresAt: number | null
}

export interface BridgeRpcRequest {
  type: 'rpc'
  id: string
  method: BridgeMethod
  payload?: unknown
}

export interface BridgeRpcResult {
  type: 'rpc-result'
  id: string
  ok: boolean
  result?: unknown
  error?: string
}

export interface BridgeRpcEvent {
  type: 'rpc-event'
  id?: string
  event: 'chunk' | 'complete' | 'error' | 'messages-changed' | 'status' | 'toast' | 'snapshot'
  payload?: unknown
}

export interface BridgePresenceEvent {
  type: 'presence'
  hostOnline: boolean
  hostKind: BridgeHostKind | null
  paired?: boolean
}

export interface BridgeHeartbeat {
  type: 'heartbeat'
  at: number
}

export type BridgeSocketMessage =
  | BridgeRpcRequest
  | BridgeRpcResult
  | BridgeRpcEvent
  | BridgePresenceEvent
  | BridgeHeartbeat
  | { type: 'hello'; role: BridgeRole; version: number }

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object'
}

export function normalizePairingCode(value: string): string {
  return value.replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
}

export function isPairingCodeFormat(value: string): boolean {
  const code = normalizePairingCode(value)
  if (code.length !== PAIRING_CODE_LENGTH) return false
  return [...code].every((char) => PAIRING_ALPHABET.includes(char))
}

export function isBridgeMethod(value: unknown): value is BridgeMethod {
  return typeof value === 'string' && (BRIDGE_METHODS as readonly string[]).includes(value)
}

export function pairingUrlFor(origin: string, code: string): string {
  const base = origin.replace(/\/$/, '')
  return `${base}/?pair=${normalizePairingCode(code)}`
}

export function desktopOfflineMessage(): string {
  return 'Desktop offline — open Relay on your Mac or Chrome to send'
}

export function desktopOnlineLabel(): string {
  return 'Desktop online'
}

export function pairDesktopLabel(): string {
  return 'Pair Desktop'
}
