export interface RelayWriteMark {
  provider: string
  text: string
  at: number
}

export function normalizeText(value: string): string {
  return value.replace(/\s+/g, ' ').trim().toLowerCase()
}

export function isRelayEcho(
  incoming: { provider: string; text: string; at?: number },
  writes: RelayWriteMark[],
  windowMs = 20_000
): boolean {
  const now = incoming.at ?? Date.now()
  const needle = normalizeText(incoming.text)
  if (!needle) return true
  return writes.some((write) => {
    if (write.provider !== incoming.provider) return false
    if (now - write.at > windowMs) return false
    const hay = normalizeText(write.text)
    return hay === needle || hay.includes(needle) || needle.includes(hay)
  })
}

export function canAutoHop(hopCount: number, maxAutoHops: number): boolean {
  return hopCount < Math.max(0, maxAutoHops)
}

export function nextHopCount(hopCount: number, fromNativeAi: boolean): number {
  return fromNativeAi ? hopCount + 1 : 0
}
