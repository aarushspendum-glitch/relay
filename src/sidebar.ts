export const SIDEBAR_MIN = 208
export const SIDEBAR_MAX = 300
export const SIDEBAR_DEFAULT = 240

export function readSidebarWidth(
  storage: Pick<Storage, 'getItem'> | null = typeof localStorage === 'undefined' ? null : localStorage
): number {
  try {
    if (!storage) return SIDEBAR_DEFAULT
    const raw = storage.getItem('relay.sidebarWidth')
    if (raw == null || raw === '') return SIDEBAR_DEFAULT
    const stored = Number(raw)
    if (Number.isFinite(stored)) return Math.min(SIDEBAR_MAX, Math.max(SIDEBAR_MIN, stored))
  } catch {
    // ignore unavailable storage
  }
  return SIDEBAR_DEFAULT
}
