import type { AuthStatus, ProviderId } from '../../shared/types'

export type ProviderViewMode = 'hidden' | 'signin' | 'inspect'

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export const MIN_PROVIDER_WIDTH = 800
export const MIN_PROVIDER_HEIGHT = 600
export const SIGNIN_POLL_MS = 1000

export function hiddenProviderBounds(winWidth: number, winHeight: number): Rect {
  return {
    x: 0,
    y: 0,
    width: Math.max(winWidth, MIN_PROVIDER_WIDTH),
    height: Math.max(winHeight, MIN_PROVIDER_HEIGHT)
  }
}

export function fallbackSignInBounds(winWidth: number, winHeight: number): Rect {
  const padX = Math.max(56, Math.round(winWidth * 0.1))
  const padTop = Math.max(118, Math.round(winHeight * 0.16))
  const padBottom = Math.max(44, Math.round(winHeight * 0.07))
  return {
    x: padX,
    y: padTop,
    width: Math.max(winWidth - padX * 2, 480),
    height: Math.max(winHeight - padTop - padBottom, 360)
  }
}

export function clampViewport(rect: Rect, winWidth: number, winHeight: number): Rect {
  const x = Math.max(0, Math.round(rect.x))
  const y = Math.max(0, Math.round(rect.y))
  const width = Math.max(1, Math.min(Math.round(rect.width), Math.max(winWidth - x, 1)))
  const height = Math.max(1, Math.min(Math.round(rect.height), Math.max(winHeight - y, 1)))
  return { x, y, width, height }
}

export function isProviderViewVisible(active: ProviderId | null, id: ProviderId): boolean {
  return active === id
}

export function shouldAutoReturnToRelay(mode: ProviderViewMode, status: AuthStatus): boolean {
  return mode === 'signin' && status === 'signed_in'
}

export function shouldCompleteSignIn(
  mode: ProviderViewMode,
  status: AuthStatus,
  sawUnsignedDuringSignIn: boolean
): boolean {
  return sawUnsignedDuringSignIn && shouldAutoReturnToRelay(mode, status)
}

export function connectedToast(label: string): string {
  return `Connected to ${label}`
}

export function windowBackground(lightTheme: boolean): string {
  return lightTheme ? '#F7FCF9' : '#1B211E'
}
