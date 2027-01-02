import {
  RELAY_EXTENSION_PROTOCOL_VERSION,
  RELAY_EXTENSION_SOURCE,
  handshakeRequest,
  isRelayExtensionMessage,
  requestMessage,
  type ExtensionMethod,
  type RelayExtensionMessage
} from '../../shared/extension-protocol'
import type { ExtensionConnectionStatus } from '../../shared/web-types'

type Pending = {
  resolve: (value: unknown) => void
  reject: (error: Error) => void
  onEvent?: (event: string, payload: unknown) => void
  timer: ReturnType<typeof setTimeout>
}

export interface BridgeTransport {
  post(message: unknown): void
  subscribe(handler: (message: unknown) => void): () => void
}

export class WindowTransport implements BridgeTransport {
  post(message: unknown): void {
    window.postMessage(message, window.location.origin)
  }

  subscribe(handler: (message: unknown) => void): () => void {
    const listener = (event: MessageEvent) => {
      if (event.source !== window) return
      handler(event.data)
    }
    window.addEventListener('message', listener)
    return () => window.removeEventListener('message', listener)
  }
}

export class ExtensionBridge {
  private pending = new Map<string, Pending>()
  private connected = false
  private version: number | null = null
  private lastError: string | null = null
  private listeners = new Set<(status: ExtensionConnectionStatus) => void>()
  private unsubscribe: (() => void) | null = null
  private handshakeWaiters: Array<(ok: boolean) => void> = []

  constructor(
    private transport: BridgeTransport,
    private timeoutMs = 20_000
  ) {}

  start(): void {
    if (this.unsubscribe) return
    this.unsubscribe = this.transport.subscribe((message) => this.onMessage(message))
  }

  stop(): void {
    this.unsubscribe?.()
    this.unsubscribe = null
  }

  status(): ExtensionConnectionStatus {
    return { connected: this.connected, version: this.version, error: this.lastError }
  }

  onStatus(cb: (status: ExtensionConnectionStatus) => void): () => void {
    this.listeners.add(cb)
    return () => this.listeners.delete(cb)
  }

  async handshake(attempts = 6, delayMs = 200): Promise<ExtensionConnectionStatus> {
    this.start()
    for (let i = 0; i < attempts; i += 1) {
      const ok = await this.tryHandshake()
      if (ok) return this.status()
      await sleep(delayMs)
    }
    this.setConnected(false, null, 'Extension not detected')
    return this.status()
  }

  async request<T>(
    method: ExtensionMethod,
    payload?: unknown,
    options?: { timeoutMs?: number; onEvent?: (event: string, payload: unknown) => void }
  ): Promise<T> {
    if (!this.connected) {
      const status = await this.handshake(3, 150)
      if (!status.connected) throw new Error('Relay Chrome extension is not connected')
    }
    const id = `req-${Date.now()}-${Math.random().toString(16).slice(2)}`
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`Relay extension request timed out: ${method}`))
      }, options?.timeoutMs ?? this.timeoutMs)
      this.pending.set(id, {
        resolve: (value) => resolve(value as T),
        reject,
        onEvent: options?.onEvent,
        timer
      })
      this.transport.post(requestMessage(id, method, payload))
    })
  }

  private tryHandshake(): Promise<boolean> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.handshakeWaiters = this.handshakeWaiters.filter((waiter) => waiter !== waiterFn)
        resolve(false)
      }, 350)
      const waiterFn = (ok: boolean) => {
        clearTimeout(timer)
        resolve(ok)
      }
      this.handshakeWaiters.push(waiterFn)
      this.transport.post(handshakeRequest())
    })
  }

  private onMessage(raw: unknown): void {
    if (!isRelayExtensionMessage(raw)) return
    const message = raw as RelayExtensionMessage
    if (message.source !== RELAY_EXTENSION_SOURCE) return
    if (message.type === 'ready' || message.type === 'handshake-ack') {
      if (message.version !== RELAY_EXTENSION_PROTOCOL_VERSION) {
        this.setConnected(false, message.version ?? null, 'Extension protocol version mismatch')
        this.flushHandshake(false)
        return
      }
      this.setConnected(true, message.version, null)
      this.flushHandshake(true)
      return
    }
    if (!message.id) return
    const pending = this.pending.get(message.id)
    if (!pending) return
    if (message.type === 'event' && message.event) {
      pending.onEvent?.(message.event, message.payload)
      return
    }
    if (message.type === 'response') {
      clearTimeout(pending.timer)
      this.pending.delete(message.id)
      if (message.ok === false) pending.reject(new Error(message.error || 'Relay extension request failed'))
      else pending.resolve(message.result)
    }
  }

  private flushHandshake(ok: boolean): void {
    const waiters = this.handshakeWaiters
    this.handshakeWaiters = []
    for (const waiter of waiters) waiter(ok)
  }

  private setConnected(connected: boolean, version: number | null, error: string | null): void {
    this.connected = connected
    this.version = version
    this.lastError = error
    const status = this.status()
    for (const listener of this.listeners) listener(status)
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
