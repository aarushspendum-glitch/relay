export const RELAY_EXTENSION_PROTOCOL_VERSION = 1
export const RELAY_WEB_SOURCE = 'relay-web'
export const RELAY_EXTENSION_SOURCE = 'relay-extension'
export const RELAY_EXTENSION_EVENT = 'relay-extension'

export type ExtensionMethod =
  | 'ping'
  | 'getStatuses'
  | 'showProvider'
  | 'hideProvider'
  | 'focusProvider'
  | 'listSidebarChats'
  | 'readHistory'
  | 'openThread'
  | 'sendAndStream'
  | 'resetSession'
  | 'getTabState'

export interface RelayWebMessage {
  source: typeof RELAY_WEB_SOURCE
  type: 'handshake' | 'request'
  version: number
  id?: string
  method?: ExtensionMethod
  payload?: unknown
}

export interface RelayExtensionMessage {
  source: typeof RELAY_EXTENSION_SOURCE
  type: 'handshake-ack' | 'response' | 'event' | 'ready'
  version: number
  id?: string
  ok?: boolean
  result?: unknown
  error?: string
  event?: string
  payload?: unknown
  capabilities?: string[]
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object'
}

export function isRelayWebMessage(value: unknown): value is RelayWebMessage {
  if (!isRecord(value)) return false
  return value.source === RELAY_WEB_SOURCE && (value.type === 'handshake' || value.type === 'request')
}

export function isRelayExtensionMessage(value: unknown): value is RelayExtensionMessage {
  if (!isRecord(value)) return false
  return (
    value.source === RELAY_EXTENSION_SOURCE &&
    (value.type === 'handshake-ack' || value.type === 'response' || value.type === 'event' || value.type === 'ready')
  )
}

export function isSupportedProtocolVersion(version: unknown): boolean {
  return version === RELAY_EXTENSION_PROTOCOL_VERSION
}

export function handshakeRequest(): RelayWebMessage {
  return {
    source: RELAY_WEB_SOURCE,
    type: 'handshake',
    version: RELAY_EXTENSION_PROTOCOL_VERSION
  }
}

export function handshakeAck(capabilities: string[] = defaultCapabilities()): RelayExtensionMessage {
  return {
    source: RELAY_EXTENSION_SOURCE,
    type: 'handshake-ack',
    version: RELAY_EXTENSION_PROTOCOL_VERSION,
    ok: true,
    capabilities
  }
}

export function defaultCapabilities(): string[] {
  return [
    'ping',
    'getStatuses',
    'showProvider',
    'hideProvider',
    'focusProvider',
    'listSidebarChats',
    'readHistory',
    'openThread',
    'sendAndStream',
    'resetSession'
  ]
}

export function requestMessage(id: string, method: ExtensionMethod, payload?: unknown): RelayWebMessage {
  return {
    source: RELAY_WEB_SOURCE,
    type: 'request',
    version: RELAY_EXTENSION_PROTOCOL_VERSION,
    id,
    method,
    payload
  }
}

export function responseMessage(
  id: string,
  result: unknown,
  error?: string
): RelayExtensionMessage {
  return {
    source: RELAY_EXTENSION_SOURCE,
    type: 'response',
    version: RELAY_EXTENSION_PROTOCOL_VERSION,
    id,
    ok: !error,
    result: error ? undefined : result,
    error
  }
}

export function validateHandshake(message: unknown): { ok: true } | { ok: false; error: string } {
  if (!isRelayWebMessage(message) || message.type !== 'handshake') {
    return { ok: false, error: 'Expected a Relay handshake message' }
  }
  if (!isSupportedProtocolVersion(message.version)) {
    return { ok: false, error: `Unsupported Relay extension protocol version ${String(message.version)}` }
  }
  return { ok: true }
}

export function validateRequest(message: unknown): { ok: true; request: RelayWebMessage } | { ok: false; error: string } {
  if (!isRelayWebMessage(message) || message.type !== 'request') {
    return { ok: false, error: 'Expected a Relay request message' }
  }
  if (!isSupportedProtocolVersion(message.version)) {
    return { ok: false, error: `Unsupported Relay extension protocol version ${String(message.version)}` }
  }
  if (!message.id || !message.method) {
    return { ok: false, error: 'Relay request is missing id or method' }
  }
  return { ok: true, request: message }
}
