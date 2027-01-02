import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import QRCode from 'qrcode'
import { WebSocketServer, type WebSocket } from 'ws'
import {
  BRIDGE_PROTOCOL_VERSION,
  isBridgeMethod,
  isRecord,
  type BridgeHostKind,
  type BridgeRpcEvent,
  type BridgeSocketMessage
} from '../shared/bridge-protocol.ts'
import { RoomStore, type RoomRecord } from './rooms.ts'
import { serveStatic } from './static.ts'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

export interface RelayServerOptions {
  port?: number
  host?: string
  distDir?: string
  publicDir?: string
  rooms?: RoomStore
  origin?: string
}

interface SocketState {
  ws: WebSocket
  role: 'host' | 'client'
  roomId: string
  token: string
}

interface PendingRpc {
  client: WebSocket
  roomId: string
  timer: ReturnType<typeof setTimeout>
}

export interface RelayServer {
  server: Server
  rooms: RoomStore
  port: number
  close: () => Promise<void>
}

export async function createRelayServer(options: RelayServerOptions = {}): Promise<RelayServer> {
  const rooms = options.rooms ?? new RoomStore()
  const distDir = options.distDir ?? join(ROOT, 'dist')
  const publicDir = options.publicDir ?? join(ROOT, 'public')
  const sockets = new Map<WebSocket, SocketState>()
  const hosts = new Map<string, WebSocket>()
  const clients = new Map<string, Set<WebSocket>>()
  const pending = new Map<string, PendingRpc>()

  const server = createServer((req, res) => {
    void handleHttp(req, res).catch((error) => {
      sendJson(res, statusOf(error), { error: error instanceof Error ? error.message : String(error) })
    })
  })

  const wss = new WebSocketServer({ noServer: true, maxPayload: 1_000_000 })

  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url || '/', 'http://relay.local')
    if (url.pathname !== '/ws/bridge') {
      socket.destroy()
      return
    }
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req)
    })
  })

  wss.on('connection', (ws, req) => {
    const url = new URL(req.url || '/', 'http://relay.local')
    const token = url.searchParams.get('token') || bearer(req)
    const roleParam = url.searchParams.get('role')
    try {
      const auth = rooms.authenticate(token)
      if (roleParam && roleParam !== auth.role) {
        ws.close(4403, 'Role mismatch')
        return
      }
      attachSocket(ws, auth.role, auth.room, token || '')
    } catch {
      ws.close(4401, 'Unauthorized')
    }
  })

  async function handleHttp(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`)
    if (req.method === 'OPTIONS' && url.pathname.startsWith('/api/bridge')) {
      writeCors(res)
      res.writeHead(204)
      res.end()
      return
    }

    if (url.pathname === '/api/bridge/health') {
      sendJson(res, 200, { ok: true, version: BRIDGE_PROTOCOL_VERSION })
      return
    }

    if (url.pathname === '/api/bridge/qr.svg' && req.method === 'GET') {
      const text = url.searchParams.get('text') || ''
      if (!isSafeQrText(text)) {
        sendJson(res, 400, { error: 'QR text must be a pairing URL' })
        return
      }
      const svg = await QRCode.toString(text, { type: 'svg', margin: 1, width: 196, color: { dark: '#1E2422', light: '#F7FCF9' } })
      writeCors(res)
      res.writeHead(200, { 'content-type': 'image/svg+xml; charset=utf-8', 'cache-control': 'no-store' })
      res.end(svg)
      return
    }

    if (url.pathname === '/api/bridge/host/register' && req.method === 'POST') {
      const body = await readJson(req)
      const hostKind = parseHostKind(body.hostKind)
      const origin = requestOrigin(req, options.origin)
      const registration = rooms.registerHost(origin, hostKind, clientIp(req))
      sendJson(res, 200, registration)
      return
    }

    if (url.pathname === '/api/bridge/host/refresh-code' && req.method === 'POST') {
      const token = bearer(req)
      const registration = rooms.refreshPairingCode(token || '', requestOrigin(req, options.origin))
      sendJson(res, 200, registration)
      return
    }

    if (url.pathname === '/api/bridge/pair' && req.method === 'POST') {
      const body = await readJson(req)
      const result = rooms.pair(String(body.code || ''), clientIp(req))
      sendJson(res, 200, result)
      return
    }

    if (url.pathname === '/api/bridge/status' && req.method === 'GET') {
      const auth = rooms.authenticate(bearer(req) || url.searchParams.get('token'))
      sendJson(res, 200, rooms.presence(auth.room, auth.role))
      return
    }

    if (url.pathname === '/api/bridge/rpc' && req.method === 'POST') {
      const auth = rooms.authenticate(bearer(req))
      if (auth.role !== 'client') {
        sendJson(res, 403, { error: 'Client token required' })
        return
      }
      rooms.sweep()
      if (!auth.room.hostOnline || !hosts.get(auth.room.roomId)) {
        sendJson(res, 503, { error: 'Desktop offline — open Relay on your Mac or Chrome to send' })
        return
      }
      const body = await readJson(req)
      if (!isBridgeMethod(body.method)) {
        sendJson(res, 400, { error: 'Unknown bridge method' })
        return
      }
      const result = await forwardRpc(auth.room, String(body.id || `http-${Date.now()}`), body.method, body.payload)
      sendJson(res, 200, { ok: true, result })
      return
    }

    if (serveStatic(req, res, [distDir, publicDir])) return
    sendJson(res, 404, { error: 'Not found' })
  }

  function attachSocket(ws: WebSocket, role: 'host' | 'client', room: RoomRecord, token: string): void {
    sockets.set(ws, { ws, role, roomId: room.roomId, token })
    if (role === 'host') {
      const previous = hosts.get(room.roomId)
      if (previous && previous !== ws) previous.close(4000, 'Host replaced')
      hosts.set(room.roomId, ws)
      rooms.markHostOnline(room)
      broadcastPresence(room)
    } else {
      const set = clients.get(room.roomId) ?? new Set<WebSocket>()
      set.add(ws)
      clients.set(room.roomId, set)
      rooms.sweep()
      send(ws, { type: 'presence', hostOnline: room.hostOnline, hostKind: room.hostKind, paired: room.clientTokens.size > 0 })
      broadcastPresence(room)
    }
    send(ws, { type: 'hello', role, version: BRIDGE_PROTOCOL_VERSION })

    ws.on('message', (raw) => {
      void onSocketMessage(ws, raw.toString()).catch((error) => {
        send(ws, { type: 'rpc-result', id: 'error', ok: false, error: error instanceof Error ? error.message : String(error) })
      })
    })
    ws.on('close', () => {
      sockets.delete(ws)
      if (role === 'host' && hosts.get(room.roomId) === ws) {
        hosts.delete(room.roomId)
        rooms.markHostOffline(room)
        broadcastPresence(room)
      }
      if (role === 'client') {
        clients.get(room.roomId)?.delete(ws)
      }
    })
  }

  async function onSocketMessage(ws: WebSocket, raw: string): Promise<void> {
    const state = sockets.get(ws)
    if (!state) return
    const room = rooms.getRoom(state.roomId)
    if (!room) return
    let message: unknown
    try {
      message = JSON.parse(raw)
    } catch {
      return
    }
    if (!isRecord(message) || typeof message.type !== 'string') return

    if (message.type === 'heartbeat') {
      if (state.role === 'host') {
        rooms.heartbeat(room)
        if (typeof message.hostKind === 'string') room.hostKind = parseHostKind(message.hostKind)
      }
      send(ws, { type: 'heartbeat', at: Date.now() })
      return
    }

    if (state.role === 'client' && message.type === 'rpc') {
      if (!isBridgeMethod(message.method) || typeof message.id !== 'string') {
        send(ws, { type: 'rpc-result', id: String(message.id || ''), ok: false, error: 'Invalid bridge request' })
        return
      }
      const method = message.method
      const requestId = message.id
      rooms.sweep()
      const host = hosts.get(room.roomId)
      if (!room.hostOnline || !host || host.readyState !== host.OPEN) {
        send(ws, {
          type: 'rpc-result',
          id: requestId,
          ok: false,
          error: 'Desktop offline — open Relay on your Mac or Chrome to send'
        })
        return
      }
      pending.set(requestId, {
        client: ws,
        roomId: room.roomId,
        timer: setTimeout(() => {
          pending.delete(requestId)
          send(ws, { type: 'rpc-result', id: requestId, ok: false, error: 'Desktop request timed out' })
        }, method === 'sendMessage' ? 180_000 : 30_000)
      })
      send(host, { type: 'rpc', id: requestId, method, payload: message.payload })
      return
    }

    if (state.role === 'host' && (message.type === 'rpc-result' || message.type === 'rpc-event')) {
      if (message.type === 'rpc-result' && typeof message.id === 'string') {
        const wait = pending.get(message.id)
        if (wait) {
          clearTimeout(wait.timer)
          pending.delete(message.id)
          send(wait.client, message as unknown as BridgeSocketMessage)
        }
      }
      if (message.type === 'rpc-event') {
        for (const client of clients.get(room.roomId) ?? []) {
          send(client, message as unknown as BridgeRpcEvent)
        }
      }
      return
    }

    if (state.role === 'host' && message.type === 'presence-request') {
      broadcastPresence(room)
    }
  }

  function broadcastPresence(room: RoomRecord): void {
    rooms.sweep()
    const event = {
      type: 'presence' as const,
      hostOnline: room.hostOnline,
      hostKind: room.hostKind,
      paired: room.clientTokens.size > 0
    }
    const host = hosts.get(room.roomId)
    if (host) send(host, event)
    for (const client of clients.get(room.roomId) ?? []) send(client, event)
  }

  function forwardRpc(room: RoomRecord, id: string, method: string, payload: unknown): Promise<unknown> {
    const host = hosts.get(room.roomId)
    if (!host) return Promise.reject(Object.assign(new Error('Desktop offline — open Relay on your Mac or Chrome to send'), { status: 503 }))
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pending.delete(id)
        reject(Object.assign(new Error('Desktop request timed out'), { status: 504 }))
      }, method === 'sendMessage' ? 180_000 : 30_000)
      pending.set(id, {
        client: {
          send: (data: string) => {
            const parsed = JSON.parse(data) as { ok?: boolean; result?: unknown; error?: string }
            clearTimeout(timer)
            pending.delete(id)
            if (parsed.ok === false) reject(Object.assign(new Error(parsed.error || 'Desktop request failed'), { status: 502 }))
            else resolve(parsed.result)
          },
          readyState: 1,
          OPEN: 1
        } as unknown as WebSocket,
        roomId: room.roomId,
        timer
      })
      send(host, { type: 'rpc', id, method, payload })
    })
  }

  const port = options.port ?? Number(process.env.PORT || 8787)
  const host = options.host ?? '0.0.0.0'
  await new Promise<void>((resolve) => server.listen(port, host, () => resolve()))
  const address = server.address()
  const boundPort = typeof address === 'object' && address ? address.port : port

  return {
    server,
    rooms,
    port: boundPort,
    close: () =>
      new Promise((resolve, reject) => {
        for (const socket of sockets.keys()) socket.close()
        wss.close()
        server.close((error) => (error ? reject(error) : resolve()))
      })
  }
}

function send(ws: WebSocket, message: BridgeSocketMessage | Record<string, unknown>): void {
  if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(message))
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  writeCors(res)
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(JSON.stringify(body))
}

function writeCors(res: ServerResponse): void {
  res.setHeader('access-control-allow-origin', '*')
  res.setHeader('access-control-allow-headers', 'authorization, content-type')
  res.setHeader('access-control-allow-methods', 'GET,POST,OPTIONS')
}

function bearer(req: IncomingMessage): string | null {
  const header = req.headers.authorization
  if (!header) return null
  const match = header.match(/^Bearer\s+(.+)$/i)
  return match?.[1] ?? null
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += buf.length
    if (size > 1_000_000) throw Object.assign(new Error('Request too large'), { status: 413 })
    chunks.push(buf)
  }
  if (!chunks.length) return {}
  const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown
  return isRecord(parsed) ? parsed : {}
}

function requestOrigin(req: IncomingMessage, fallback?: string): string {
  if (fallback) return fallback.replace(/\/$/, '')
  const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0]
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '127.0.0.1')
  return `${proto}://${host}`
}

function clientIp(req: IncomingMessage): string {
  return String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown')
    .split(',')[0]
    .trim()
}

function parseHostKind(value: unknown): BridgeHostKind | null {
  if (value === 'chrome-extension' || value === 'electron' || value === 'web') return value
  return null
}

function isSafeQrText(text: string): boolean {
  try {
    const url = new URL(text)
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.searchParams.has('pair')
  } catch {
    return false
  }
}

function statusOf(error: unknown): number {
  if (error && typeof error === 'object' && 'status' in error && typeof error.status === 'number') return error.status
  return 500
}
