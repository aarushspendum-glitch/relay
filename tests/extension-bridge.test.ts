import { describe, expect, it } from 'vitest'
import {
  RELAY_EXTENSION_PROTOCOL_VERSION,
  handshakeAck,
  handshakeRequest,
  isSupportedProtocolVersion,
  requestMessage,
  responseMessage,
  validateHandshake,
  validateRequest
} from '../shared/extension-protocol'
import { ExtensionBridge, type BridgeTransport } from '../src/runtime/extension-bridge'

class MockTransport implements BridgeTransport {
  handler: ((message: unknown) => void) | null = null
  posted: unknown[] = []
  reply: ((message: unknown) => unknown | unknown[]) | null = null

  post(message: unknown): void {
    this.posted.push(message)
    const reply = this.reply?.(message)
    if (!reply) return
    const messages = Array.isArray(reply) ? reply : [reply]
    for (const item of messages) this.handler?.(item)
  }

  subscribe(handler: (message: unknown) => void): () => void {
    this.handler = handler
    return () => {
      this.handler = null
    }
  }
}

describe('extension bridge protocol', () => {
  it('accepts a matching handshake and rejects the wrong version', () => {
    expect(validateHandshake(handshakeRequest())).toEqual({ ok: true })
    expect(validateHandshake({ ...handshakeRequest(), version: 99 }).ok).toBe(false)
    expect(isSupportedProtocolVersion(RELAY_EXTENSION_PROTOCOL_VERSION)).toBe(true)
    expect(handshakeAck().type).toBe('handshake-ack')
  })

  it('validates request ids and methods', () => {
    expect(validateRequest(requestMessage('1', 'ping')).ok).toBe(true)
    expect(validateRequest({ ...requestMessage('1', 'ping'), id: undefined }).ok).toBe(false)
  })

  it('completes a handshake and request/response cycle', async () => {
    const transport = new MockTransport()
    transport.reply = (message) => {
      const data = message as { type?: string; id?: string; method?: string }
      if (data.type === 'handshake') return handshakeAck()
      if (data.type === 'request' && data.id) return responseMessage(data.id, { pong: data.method })
      return []
    }
    const bridge = new ExtensionBridge(transport, 1000)
    const status = await bridge.handshake(1, 10)
    expect(status.connected).toBe(true)
    expect(status.version).toBe(1)
    await expect(bridge.request('ping')).resolves.toEqual({ pong: 'ping' })
  })

  it('reports a missing extension after handshake attempts fail', async () => {
    const transport = new MockTransport()
    const bridge = new ExtensionBridge(transport, 200)
    const status = await bridge.handshake(2, 10)
    expect(status.connected).toBe(false)
    expect(status.error).toMatch(/not detected/i)
  })

  it('surfaces streaming events for a request', async () => {
    const transport = new MockTransport()
    transport.reply = (message) => {
      const data = message as { type?: string; id?: string }
      if (data.type === 'handshake') return handshakeAck()
      if (data.type === 'request' && data.id) {
        return [
          {
            source: 'relay-extension',
            type: 'event',
            version: 1,
            id: data.id,
            event: 'chunk',
            payload: { text: 'Hel' }
          },
          responseMessage(data.id, 'Hello')
        ]
      }
      return []
    }
    const bridge = new ExtensionBridge(transport, 1000)
    await bridge.handshake(1, 10)
    const chunks: string[] = []
    const reply = await bridge.request<string>('sendAndStream', { prompt: 'Hi' }, {
      onEvent: (_event, payload) => {
        chunks.push(String((payload as { text: string }).text))
      }
    })
    expect(chunks).toEqual(['Hel'])
    expect(reply).toBe('Hello')
  })
})
