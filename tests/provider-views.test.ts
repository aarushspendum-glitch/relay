import { describe, expect, it } from 'vitest'
import { PROVIDERS } from '../shared/types'
import {
  clampViewport,
  connectedToast,
  fallbackSignInBounds,
  hiddenProviderBounds,
  isProviderViewVisible,
  shouldAutoReturnToRelay,
  shouldCompleteSignIn,
  SIGNIN_POLL_MS,
  windowBackground
} from '../electron/main/view-state'

describe('provider view visibility', () => {
  it('keeps every provider view hidden during normal Relay use', () => {
    for (const id of PROVIDERS) {
      expect(isProviderViewVisible(null, id)).toBe(false)
    }
  })

  it('shows only the provider currently signing in or being inspected', () => {
    expect(isProviderViewVisible('chatgpt', 'chatgpt')).toBe(true)
    expect(isProviderViewVisible('chatgpt', 'claude')).toBe(false)
    expect(isProviderViewVisible('chatgpt', 'grok')).toBe(false)
  })

  it('keeps hidden provider views at a usable internal size for background streaming', () => {
    expect(hiddenProviderBounds(1440, 920)).toEqual({ x: 0, y: 0, width: 1440, height: 920 })
    expect(hiddenProviderBounds(400, 300)).toEqual({ x: 0, y: 0, width: 800, height: 600 })
  })

  it('places the sign-in view in a centered inset frame rather than the full window', () => {
    const bounds = fallbackSignInBounds(1440, 920)
    expect(bounds.x).toBeGreaterThan(0)
    expect(bounds.y).toBeGreaterThan(56)
    expect(bounds.width).toBeLessThan(1440)
    expect(bounds.height).toBeLessThan(920)
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(1440)
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(920)
  })

  it('clamps a reported sign-in viewport to the window', () => {
    expect(clampViewport({ x: -12, y: 80.4, width: 2000, height: 40.6 }, 1440, 920)).toEqual({
      x: 0,
      y: 80,
      width: 1440,
      height: 41
    })
  })
})

describe('sign-in auto return', () => {
  it('returns to Relay immediately when sign-in reaches signed_in', () => {
    expect(shouldAutoReturnToRelay('signin', 'signed_in')).toBe(true)
    expect(shouldAutoReturnToRelay('signin', 'signed_out')).toBe(false)
    expect(shouldAutoReturnToRelay('signin', 'verification_needed')).toBe(false)
    expect(shouldAutoReturnToRelay('signin', 'unknown')).toBe(false)
  })

  it('waits until sign-in has first seen an unsigned state before auto-returning', () => {
    expect(shouldCompleteSignIn('signin', 'signed_in', false)).toBe(false)
    expect(shouldCompleteSignIn('signin', 'signed_out', true)).toBe(false)
    expect(shouldCompleteSignIn('signin', 'signed_in', true)).toBe(true)
    expect(shouldCompleteSignIn('inspect', 'signed_in', true)).toBe(false)
  })

  it('does not auto-close a debug inspect view after sign-in', () => {
    expect(shouldAutoReturnToRelay('inspect', 'signed_in')).toBe(false)
    expect(shouldAutoReturnToRelay('hidden', 'signed_in')).toBe(false)
  })

  it('polls auth about once a second and names the connected provider', () => {
    expect(SIGNIN_POLL_MS).toBe(1000)
    expect(connectedToast('ChatGPT')).toBe('Connected to ChatGPT')
    expect(connectedToast('Claude')).toBe('Connected to Claude')
    expect(connectedToast('Grok')).toBe('Connected to Grok')
  })
})

describe('window chrome', () => {
  it('uses the matching background for light and dark display modes', () => {
    expect(windowBackground(false)).toBe('#0c0d12')
    expect(windowBackground(true)).toBe('#f3f1f8')
  })
})
