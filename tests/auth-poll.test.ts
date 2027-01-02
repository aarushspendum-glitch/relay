import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { isAuthChallengeUrl, passiveAuthStatus, shouldSkipDomAuthPoll } from '../electron/main/auth-poll'
import { googleOAuthFilterUrls } from '../electron/main/ua'
import { providerFromSignInError } from '../src/ui'

describe('auth polling guard', () => {
  it('skips DOM polling while a provider view is still loading', () => {
    expect(shouldSkipDomAuthPoll('https://chatgpt.com/', true)).toBe(true)
    expect(passiveAuthStatus('https://chatgpt.com/', true)).toBe('unknown')
  })

  it('skips Google, OpenAI, xAI, Auth0, and Cloudflare challenge pages', () => {
    const blocked = [
      'https://accounts.google.com/signin/v2/identifier',
      'https://accounts.google.com/v3/signin/challenge/pwd',
      'https://gds.google.com/web/landing',
      'https://myaccount.google.com/signinoptions/two-step-verification',
      'https://auth.openai.com/log-in',
      'https://chatgpt.com/api/auth/session',
      'https://claude.ai/login',
      'https://accounts.x.ai/sign-in',
      'https://challenges.cloudflare.com/cdn-cgi/challenge-platform/',
      'https://example.auth0.com/login'
    ]
    for (const url of blocked) {
      expect(isAuthChallengeUrl(url)).toBe(true)
      expect(shouldSkipDomAuthPoll(url, false)).toBe(true)
    }
  })

  it('polls only after navigation returns to the signed-in provider app', () => {
    expect(shouldSkipDomAuthPoll('https://chatgpt.com/', false)).toBe(false)
    expect(shouldSkipDomAuthPoll('https://claude.ai/new', false)).toBe(false)
    expect(shouldSkipDomAuthPoll('https://grok.com/', false)).toBe(false)
    expect(isAuthChallengeUrl('https://chatgpt.com/')).toBe(false)
  })

  it('treats auth hosts as signed out without inspecting the DOM', () => {
    expect(passiveAuthStatus('https://accounts.google.com/signin/v2/identifier', false)).toBe('signed_out')
    expect(passiveAuthStatus('https://accounts.google.com/v3/signin/challenge/pwd', false)).toBe('verification_needed')
    expect(passiveAuthStatus('https://challenges.cloudflare.com/foo', false)).toBe('verification_needed')
  })
})

describe('google oauth header filter', () => {
  it('rewrites only Google OAuth hosts instead of every google.com page', () => {
    const urls = googleOAuthFilterUrls()
    expect(urls).toContain('*://accounts.google.com/*')
    expect(urls).toContain('*://gds.google.com/*')
    expect(urls).toContain('*://*.google.com/o/oauth2/*')
    expect(urls).not.toContain('*://*.google.com/*')
  })
})

describe('sidebar and sign-in UI controls', () => {
  const app = readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8')
  const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8')

  it('removes dead Cloud saves and the fake General project dropdown', () => {
    expect(app).not.toContain('Cloud saves')
    expect(app).not.toContain('project-select')
    expect(app).toContain('Project notes')
    expect(app).toContain('New chat')
    expect(app).toContain('Search chats')
    expect(app).toContain('Import chat')
    expect(app).toContain('Settings')
  })

  it('pads the collapsed macOS top bar clear of the traffic lights', () => {
    expect(css).toContain('.app.mac.collapsed .topbar { padding-left: 80px; }')
    expect(css).toContain('.app.mac .sidebar-title { padding-left: 78px; }')
  })

  it('shows a padded sign-in callout and explicit sign-in sheet actions', () => {
    expect(app).toContain('status-banner')
    expect(app).toContain('Done — Back to Relay')
    expect(app).toContain('Cancel')
    expect(providerFromSignInError('ChatGPT needs sign-in')).toBe('chatgpt')
    expect(providerFromSignInError('Claude needs sign-in')).toBe('claude')
    expect(providerFromSignInError('Grok needs sign-in')).toBe('grok')
  })
})
