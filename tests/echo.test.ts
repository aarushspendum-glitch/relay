import { describe, expect, it } from 'vitest'
import { canAutoHop, isRelayEcho, nextHopCount } from '../electron/orchestrator/echo'

describe('echo and loop prevention', () => {
  it('ignores Relay-originated writes', () => {
    const writes = [{ provider: 'chatgpt', text: 'Hello from Relay', at: Date.now() }]
    expect(isRelayEcho({ provider: 'chatgpt', text: 'Hello from Relay' }, writes)).toBe(true)
  })

  it('allows genuine native turns through', () => {
    const writes = [{ provider: 'chatgpt', text: 'Hello from Relay', at: Date.now() }]
    expect(isRelayEcho({ provider: 'chatgpt', text: 'A totally different native reply' }, writes)).toBe(false)
  })

  it('expires old write marks', () => {
    const writes = [{ provider: 'claude', text: 'stale', at: Date.now() - 60_000 }]
    expect(isRelayEcho({ provider: 'claude', text: 'stale' }, writes, 20_000)).toBe(false)
  })

  it('stops auto hops at maxAutoHops', () => {
    expect(canAutoHop(0, 2)).toBe(true)
    expect(canAutoHop(2, 2)).toBe(false)
  })

  it('resets hop count for user turns and increments for native AI turns', () => {
    expect(nextHopCount(3, false)).toBe(0)
    expect(nextHopCount(1, true)).toBe(2)
  })
})
