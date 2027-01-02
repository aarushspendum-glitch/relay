import { afterEach, describe, expect, it } from 'vitest'
import { WebSocket } from 'ws'
import { createRelayServer, type RelayServer } from '../server/bridge-server.ts'

async function json(url: string, init?: RequestInit) {
  const response = await fetch(url, init)
  const body = await response.json()
  return { response, body }
}

function waitFor(socket: WebSocket, predicate: (message: Record<string, unknown>) => boolean): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out waiting for socket message')), 4000)
    const onMessage = (raw: WebSocket.RawData) => {
      const message = JSON.parse(String(raw)) as Record<string, unknown>
      if (!predicate(message)) return
      clearTimeout(timer)
      socket.off('message', onMessage)
      resolve(message)
    }
    socket.on('message', onMessage)
  })
}

describe('phone-to-desktop bridge routing', () => {
  let relay: RelayServer | null = null

  afterEach(async () => {
    await relay?.close()
    relay = null
  })

  it('routes a phone prompt to the desktop host and streams the reply', async () => {
    relay = await createRelayServer({ port: 0, host: '127.0.0.1' })
    const base = `http://127.0.0.1:${relay.port}`
    const registered = await json(`${base}/api/bridge/host/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ hostKind: 'web' })
    })
    expect(registered.response.status).toBe(200)
    const paired = await json(`${base}/api/bridge/pair`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: registered.body.pairingCode })
    })
    expect(paired.response.status).toBe(200)

    const host = new WebSocket(`ws://127.0.0.1:${relay.port}/ws/bridge?role=host&token=${registered.body.hostToken}`)
    const client = new WebSocket(`ws://127.0.0.1:${relay.port}/ws/bridge?role=client&token=${paired.body.clientToken}`)
    await Promise.all([
      new Promise((resolve) => host.once('open', resolve)),
      new Promise((resolve) => client.once('open', resolve))
    ])

    host.on('message', (raw) => {
      const message = JSON.parse(String(raw)) as { type?: string; id?: string; method?: string }
      if (message.type !== 'rpc') return
      host.send(JSON.stringify({ type: 'rpc-event', id: message.id, event: 'chunk', payload: { text: 'Hello from desktop' } }))
      host.send(JSON.stringify({ type: 'rpc-result', id: message.id, ok: true, result: true }))
    })

    const chunkPromise = waitFor(client, (message) => message.type === 'rpc-event')
    client.send(JSON.stringify({ type: 'rpc', id: 'rpc-1', method: 'sendMessage', payload: { groupId: 'g1', content: '@grok hi' } }))
    const result = await waitFor(client, (message) => message.type === 'rpc-result' && message.id === 'rpc-1')
    const chunk = await chunkPromise
    expect(result.ok).toBe(true)
    expect(chunk.event).toBe('chunk')
    host.close()
    client.close()
  })

  it('rejects unauthorized sockets and reports desktop offline', async () => {
    relay = await createRelayServer({ port: 0, host: '127.0.0.1' })
    const base = `http://127.0.0.1:${relay.port}`
    const registered = await json(`${base}/api/bridge/host/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ hostKind: 'electron' })
    })
    const paired = await json(`${base}/api/bridge/pair`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ code: registered.body.pairingCode })
    })

    const denied = await json(`${base}/api/bridge/status`, {
      headers: { authorization: 'Bearer forged-token' }
    })
    expect(denied.response.status).toBe(401)

    const badSocket = new WebSocket(`ws://127.0.0.1:${relay.port}/ws/bridge?role=client&token=forged-token`)
    const closeCode = await new Promise<number>((resolve) => badSocket.once('close', (code) => resolve(code)))
    expect(closeCode).toBe(4401)

    const offline = await json(`${base}/api/bridge/rpc`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${paired.body.clientToken}`
      },
      body: JSON.stringify({ method: 'sendMessage', payload: { groupId: 'g1', content: 'hi' } })
    })
    expect(offline.response.status).toBe(503)
    expect(String(offline.body.error)).toMatch(/Desktop offline/)
  })
})
