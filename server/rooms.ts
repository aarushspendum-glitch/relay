import {
  HOST_OFFLINE_MS,
  PAIRING_CODE_TTL_MS,
  pairingUrlFor,
  normalizePairingCode,
  isPairingCodeFormat,
  type BridgeHostKind,
  type BridgeHostRegistration,
  type BridgePairResult,
  type BridgePresence
} from '../shared/bridge-protocol.ts'
import { generatePairingCode, generateToken, tokensEqual } from './crypto.ts'

export interface Clock {
  now(): number
}

export interface RoomRecord {
  roomId: string
  hostToken: string
  clientTokens: Set<string>
  pairingCode: string
  pairingExpiresAt: number
  hostKind: BridgeHostKind | null
  hostOnline: boolean
  lastHostBeat: number
  createdAt: number
  origin: string
  ip: string
}

export interface RoomStoreOptions {
  clock?: Clock
  pairingTtlMs?: number
  hostOfflineMs?: number
  maxRooms?: number
  generateCode?: () => string
  generateSecret?: () => string
}

const systemClock: Clock = { now: () => Date.now() }

export class RoomStore {
  private rooms = new Map<string, RoomRecord>()
  private codes = new Map<string, string>()
  private hostTokens = new Map<string, string>()
  private clientTokens = new Map<string, string>()
  private pairFailures = new Map<string, { count: number; resetAt: number }>()
  private registrations = new Map<string, { count: number; resetAt: number }>()
  private roomsByIp = new Map<string, number>()
  private clock: Clock
  private pairingTtlMs: number
  private hostOfflineMs: number
  private maxRooms: number
  private generateCode: () => string
  private generateSecret: () => string

  constructor(options: RoomStoreOptions = {}) {
    this.clock = options.clock ?? systemClock
    this.pairingTtlMs = options.pairingTtlMs ?? PAIRING_CODE_TTL_MS
    this.hostOfflineMs = options.hostOfflineMs ?? HOST_OFFLINE_MS
    this.maxRooms = options.maxRooms ?? 500
    this.generateCode = options.generateCode ?? generatePairingCode
    this.generateSecret = options.generateSecret ?? generateToken
  }

  registerHost(origin: string, hostKind: BridgeHostKind | null = null, ip = 'unknown'): BridgeHostRegistration {
    this.sweep()
    this.assertRegisterRate(ip)
    if (this.rooms.size >= this.maxRooms) {
      throw Object.assign(new Error('Too many relay rooms'), { status: 429 })
    }
    if ((this.roomsByIp.get(ip) ?? 0) >= 20) {
      throw Object.assign(new Error('Too many relay rooms from this network'), { status: 429 })
    }
    const roomId = this.generateSecret().slice(0, 24)
    const hostToken = this.generateSecret()
    const pairingCode = this.allocateCode()
    const now = this.clock.now()
    const room: RoomRecord = {
      roomId,
      hostToken,
      clientTokens: new Set(),
      pairingCode,
      pairingExpiresAt: now + this.pairingTtlMs,
      hostKind,
      hostOnline: false,
      lastHostBeat: 0,
      createdAt: now,
      origin,
      ip
    }
    this.rooms.set(roomId, room)
    this.codes.set(pairingCode, roomId)
    this.hostTokens.set(hostToken, roomId)
    this.roomsByIp.set(ip, (this.roomsByIp.get(ip) ?? 0) + 1)
    this.recordRegistration(ip)
    return this.registration(room)
  }

  refreshPairingCode(hostToken: string, origin?: string): BridgeHostRegistration {
    const room = this.requireHost(hostToken)
    this.codes.delete(room.pairingCode)
    room.pairingCode = this.allocateCode()
    room.pairingExpiresAt = this.clock.now() + this.pairingTtlMs
    if (origin) room.origin = origin
    this.codes.set(room.pairingCode, room.roomId)
    return this.registration(room)
  }

  pair(codeInput: string, ip = 'unknown'): BridgePairResult {
    this.sweep()
    this.assertPairRate(ip)
    const code = normalizePairingCode(codeInput)
    if (!isPairingCodeFormat(code)) {
      this.recordPairFailure(ip)
      throw Object.assign(new Error('Enter a valid 6-character pairing code'), { status: 400 })
    }
    const roomId = this.codes.get(code)
    const room = roomId ? this.rooms.get(roomId) : undefined
    if (!room || room.pairingCode !== code) {
      this.recordPairFailure(ip)
      throw Object.assign(new Error('Pairing code was not found'), { status: 404 })
    }
    if (room.pairingExpiresAt <= this.clock.now()) {
      this.recordPairFailure(ip)
      throw Object.assign(new Error('Pairing code expired'), { status: 410 })
    }
    const clientToken = this.generateSecret()
    room.clientTokens.add(clientToken)
    this.clientTokens.set(clientToken, room.roomId)
    this.refreshHostPresence(room)
    return {
      roomId: room.roomId,
      clientToken,
      hostOnline: room.hostOnline,
      hostKind: room.hostKind
    }
  }

  authenticate(token: string | null | undefined): { room: RoomRecord; role: 'host' | 'client' } {
    if (!token) throw Object.assign(new Error('Missing relay token'), { status: 401 })
    const hostRoomId = this.hostTokens.get(token)
    if (hostRoomId) {
      const room = this.rooms.get(hostRoomId)
      if (room && tokensEqual(room.hostToken, token)) return { room, role: 'host' }
    }
    const clientRoomId = this.clientTokens.get(token)
    if (clientRoomId) {
      const room = this.rooms.get(clientRoomId)
      if (room && [...room.clientTokens].some((item) => tokensEqual(item, token))) {
        return { room, role: 'client' }
      }
    }
    throw Object.assign(new Error('Invalid relay token'), { status: 401 })
  }

  markHostOnline(room: RoomRecord, hostKind?: BridgeHostKind | null): void {
    room.hostOnline = true
    room.lastHostBeat = this.clock.now()
    if (hostKind) room.hostKind = hostKind
  }

  markHostOffline(room: RoomRecord): void {
    room.hostOnline = false
  }

  heartbeat(room: RoomRecord): void {
    room.lastHostBeat = this.clock.now()
    room.hostOnline = true
  }

  presence(room: RoomRecord, role: 'host' | 'client'): BridgePresence {
    this.refreshHostPresence(room)
    return {
      hostOnline: room.hostOnline,
      hostKind: room.hostKind,
      paired: room.clientTokens.size > 0,
      pairingCode: role === 'host' ? room.pairingCode : null,
      pairingUrl: role === 'host' ? pairingUrlFor(room.origin, room.pairingCode) : null,
      expiresAt: role === 'host' ? room.pairingExpiresAt : null
    }
  }

  getRoom(roomId: string): RoomRecord | undefined {
    return this.rooms.get(roomId)
  }

  sweep(): void {
    const now = this.clock.now()
    for (const room of this.rooms.values()) {
      this.refreshHostPresence(room)
      const idle = now - Math.max(room.createdAt, room.lastHostBeat) > 24 * 60 * 60 * 1000
      if (idle && !room.hostOnline && room.clientTokens.size === 0) this.dropRoom(room)
    }
  }

  private requireHost(hostToken: string): RoomRecord {
    const auth = this.authenticate(hostToken)
    if (auth.role !== 'host') throw Object.assign(new Error('Host token required'), { status: 403 })
    return auth.room
  }

  private registration(room: RoomRecord): BridgeHostRegistration {
    return {
      roomId: room.roomId,
      hostToken: room.hostToken,
      pairingCode: room.pairingCode,
      pairingUrl: pairingUrlFor(room.origin, room.pairingCode),
      expiresAt: room.pairingExpiresAt
    }
  }

  private allocateCode(): string {
    for (let i = 0; i < 20; i += 1) {
      const code = this.generateCode()
      if (!this.codes.has(code)) return code
    }
    throw new Error('Could not allocate a pairing code')
  }

  private refreshHostPresence(room: RoomRecord): void {
    if (!room.hostOnline) return
    if (this.clock.now() - room.lastHostBeat > this.hostOfflineMs) room.hostOnline = false
  }

  private dropRoom(room: RoomRecord): void {
    this.rooms.delete(room.roomId)
    this.codes.delete(room.pairingCode)
    this.hostTokens.delete(room.hostToken)
    for (const token of room.clientTokens) this.clientTokens.delete(token)
    const remaining = (this.roomsByIp.get(room.ip) ?? 1) - 1
    if (remaining <= 0) this.roomsByIp.delete(room.ip)
    else this.roomsByIp.set(room.ip, remaining)
  }

  private assertRegisterRate(ip: string): void {
    const now = this.clock.now()
    const current = this.registrations.get(ip)
    if (!current || current.resetAt <= now) return
    if (current.count >= 8) {
      throw Object.assign(new Error('Too many relay rooms created from this network'), { status: 429 })
    }
  }

  private recordRegistration(ip: string): void {
    const now = this.clock.now()
    const current = this.registrations.get(ip)
    if (!current || current.resetAt <= now) {
      this.registrations.set(ip, { count: 1, resetAt: now + 10 * 60 * 1000 })
      return
    }
    current.count += 1
  }

  private assertPairRate(ip: string): void {
    const now = this.clock.now()
    const current = this.pairFailures.get(ip)
    if (!current || current.resetAt <= now) return
    if (current.count >= 12) {
      throw Object.assign(new Error('Too many pairing attempts'), { status: 429 })
    }
  }

  private recordPairFailure(ip: string): void {
    const now = this.clock.now()
    const current = this.pairFailures.get(ip)
    if (!current || current.resetAt <= now) {
      this.pairFailures.set(ip, { count: 1, resetAt: now + 10 * 60 * 1000 })
      return
    }
    current.count += 1
  }
}
