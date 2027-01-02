import type { AuthStatus } from '../../shared/types'
import { isProviderAppUrl } from './ua'

const AUTH_HOSTS = [
  'accounts.google.com',
  'gds.google.com',
  'myaccount.google.com',
  'accounts.youtube.com',
  'oauth2.googleapis.com',
  'auth.openai.com',
  'auth0.com',
  'challenges.cloudflare.com',
  'accounts.x.ai',
  'appleid.apple.com',
  'login.live.com',
  'login.microsoftonline.com'
]

const AUTH_PATH = /\/(login|log-in|signin|sign-in|signup|sign-up|oauth|auth|challenge|captcha|verify|verification)(\/|$|\?)/i

function hostnameOf(raw: string): string {
  try {
    return new URL(raw).hostname.toLowerCase()
  } catch {
    return ''
  }
}

export function isAuthChallengeUrl(raw: string): boolean {
  if (!raw) return false
  const host = hostnameOf(raw)
  if (!host) return /challenge|captcha|accounts\.google|auth0|cloudflare/i.test(raw)
  if (AUTH_HOSTS.some((item) => host === item || host.endsWith(`.${item}`))) return true
  if (host.endsWith('.google.com') && /\/o\/oauth2|\/signin|\/challenge|\/v3\/signin/i.test(raw)) return true
  try {
    const url = new URL(raw)
    const path = `${url.pathname}${url.search}`.toLowerCase()
    if (AUTH_PATH.test(path) || /challenge|captcha|cdn-cgi|turnstile/.test(path)) return true
    if (isProviderAppUrl(raw) && /\/api\/auth|\/login|\/auth/.test(path)) return true
  } catch {
    return false
  }
  return false
}

export function shouldSkipDomAuthPoll(url: string, isLoading: boolean): boolean {
  if (isLoading || !url) return true
  if (isAuthChallengeUrl(url)) return true
  return !isProviderAppUrl(url)
}

export function passiveAuthStatus(url: string, isLoading: boolean): AuthStatus {
  if (isLoading || !url) return 'unknown'
  const lower = url.toLowerCase()
  if (/challenge|captcha|cdn-cgi|turnstile|challenges\.cloudflare|verify you are human/.test(lower)) {
    return 'verification_needed'
  }
  if (isAuthChallengeUrl(url) || !isProviderAppUrl(url)) return 'signed_out'
  return 'unknown'
}
