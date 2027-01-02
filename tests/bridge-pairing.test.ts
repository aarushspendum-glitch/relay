import { describe, expect, it } from 'vitest'
import { generatePairingCode } from '../server/crypto.ts'
import { RoomStore } from '../server/rooms.ts'
import { isPairingCodeFormat, normalizePairingCode } from '../shared/bridge-protocol.ts'

describe('pairing codes and tokens', () => {
  it('generates 6-character codes from the unambiguous alphabet', () => {
    const codes = new Set(Array.from({ length: 40 }, () => generatePairingCode()))
    expect(codes.size).toBeGreaterThan(30)
    for (const code of codes) {
      expect(code).toHaveLength(6)
      expect(isPairingCodeFormat(code)).toBe(true)
      expect(code).not.toMatch(/[01IO]/)
    }
    expect(normalizePairingCode(' ab-c123 ')).toBe('ABC123')
  })

  it('expires pairing codes and rejects unknown codes', () => {
    let now = 1_000
    const store = new RoomStore({
      clock: { now: () => now },
      pairingTtlMs: 5_000,
      generateCode: () => 'ABC234',
      generateSecret: () => `secret-${now}-${Math.random().toString(16).slice(2)}xxxxxxxx`
    })
    const host = store.registerHost('https://relay.example')
    expect(host.pairingCode).toBe('ABC234')
    expect(store.pair('abc234').clientToken).toBeTruthy()
    now = 7_000
    expect(() => store.pair('ABC234')).toThrow(/expired/)
    expect(() => store.pair('ZZZZZZ')).toThrow(/not found|valid/)
  })

  it('rejects missing or forged bearer tokens', () => {
    const store = new RoomStore()
    const host = store.registerHost('http://127.0.0.1:8787')
    const paired = store.pair(host.pairingCode)
    expect(store.authenticate(host.hostToken).role).toBe('host')
    expect(store.authenticate(paired.clientToken).role).toBe('client')
    expect(() => store.authenticate('')).toThrow(/Missing/)
    expect(() => store.authenticate('nope')).toThrow(/Invalid/)
    expect(() => store.refreshPairingCode(paired.clientToken)).toThrow(/Host token/)
  })
})
