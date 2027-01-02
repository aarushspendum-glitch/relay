import { describe, expect, it } from 'vitest'
import {
  canBrowseOffline,
  connectionPillLabel,
  isMobileViewport,
  isPhoneBrowser,
  sendBlockedReason,
  shouldShowConnectPhone,
  shouldShowExtensionBanner,
  shouldShowPairCard
} from '../src/runtime/mobile.ts'

describe('mobile web bridge state', () => {
  it('treats iPhone and Android browsers as phone clients', () => {
    expect(isPhoneBrowser('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)', 390)).toBe(true)
    expect(isPhoneBrowser('Mozilla/5.0 (Linux; Android 14; Pixel 8)', 412)).toBe(true)
    expect(isPhoneBrowser('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 1280)).toBe(false)
    expect(isMobileViewport(390)).toBe(true)
    expect(isMobileViewport(768)).toBe(false)
  })

  it('shows the pair card on phones and the extension banner on desktop web', () => {
    const phone = {
      mode: 'phone' as const,
      paired: false,
      hostOnline: false,
      extensionConnected: false,
      hosting: false
    }
    const desktop = { ...phone, mode: 'desktop-web' as const }
    expect(shouldShowPairCard(phone)).toBe(true)
    expect(shouldShowExtensionBanner(phone)).toBe(false)
    expect(shouldShowPairCard(desktop)).toBe(false)
    expect(shouldShowExtensionBanner(desktop)).toBe(true)
    expect(shouldShowConnectPhone({ ...desktop, extensionConnected: true })).toBe(true)
    expect(connectionPillLabel({ ...desktop, hosting: true, paired: true })).toBe('Phone connected')
    expect(connectionPillLabel(phone)).toBe('Pair Desktop')
    expect(connectionPillLabel({ ...phone, paired: true, hostOnline: true })).toBe('Desktop online')
    expect(connectionPillLabel({ ...phone, paired: true, hostOnline: false })).toBe('Desktop offline')
  })

  it('blocks phone sends while the desktop is offline and still allows browsing', () => {
    const offline = { mode: 'phone' as const, paired: true, hostOnline: false }
    expect(sendBlockedReason(offline)).toMatch(/Desktop offline/)
    expect(canBrowseOffline(offline)).toBe(true)
    expect(sendBlockedReason({ mode: 'phone', paired: true, hostOnline: true })).toBeNull()
    expect(sendBlockedReason({ mode: 'desktop-web', paired: false, hostOnline: false })).toBeNull()
  })
})
