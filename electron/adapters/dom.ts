import type { AuthStatus, ChatKind, HistoryTurn, SidebarChat } from '../../shared/types'
import type { SelectorSet } from './types'

export function queryFirst(root: ParentNode, selectors: string[]): Element | null {
  for (const selector of selectors) {
    if (selector.includes(':has-text(')) continue
    try {
      const found = root.querySelector(selector)
      if (found) return found
    } catch {
      // Invalid selector in a remote override should not break fallbacks.
    }
  }
  return null
}

export function queryAll(root: ParentNode, selectors: string[]): Element[] {
  const seen = new Set<Element>()
  const out: Element[] = []
  for (const selector of selectors) {
    if (selector.includes(':has-text(')) continue
    try {
      for (const el of Array.from(root.querySelectorAll(selector))) {
        if (!seen.has(el)) {
          seen.add(el)
          out.push(el)
        }
      }
    } catch {
      // skip invalid
    }
  }
  return out
}

export function textOf(el: Element | null): string {
  if (!el) return ''
  return (el.textContent || '').replace(/\u00a0/g, ' ').trim()
}

export function detectAuthFromDocument(doc: Document, selectors: SelectorSet, href: string): AuthStatus {
  const url = href.toLowerCase()
  if (
    url.includes('/login') ||
    url.includes('/auth') ||
    url.includes('accounts.google.com') ||
    url.includes('appleid.apple.com') ||
    url.includes('challenge')
  ) {
    if (url.includes('challenge') || url.includes('captcha') || url.includes('verify')) {
      return 'verification_needed'
    }
    return 'signed_out'
  }
  if (queryFirst(doc, selectors.verification)) return 'verification_needed'
  const iframeChallenge = Array.from(doc.querySelectorAll('iframe')).some((frame) =>
    /captcha|challenge|turnstile|cloudflare|verify/i.test(
      `${frame.getAttribute('src') || ''} ${frame.getAttribute('title') || ''}`
    )
  )
  if (iframeChallenge) return 'verification_needed'
  const bodyText = (doc.body?.innerText || doc.body?.textContent || '').toLowerCase()
  if (
    bodyText.includes('verify you are human') ||
    bodyText.includes('unusual traffic') ||
    bodyText.includes('captcha') ||
    bodyText.includes('checking your browser')
  ) {
    return 'verification_needed'
  }
  const loginHint =
    queryFirst(doc, selectors.login) ||
    Array.from(doc.querySelectorAll('button, a')).some((el) =>
      /^(log in|sign in|sign up|continue with google|continue with apple)$/i.test((el.textContent || '').trim())
    )
  if (loginHint) return 'signed_out'
  if (queryFirst(doc, selectors.composer)) return 'signed_in'
  return 'unknown'
}

export function classifyChat(url: string, title: string): ChatKind {
  const hay = `${url} ${title}`.toLowerCase()
  if (
    hay.includes('/codex') ||
    hay.includes('/code/') ||
    hay.includes('claude.ai/code') ||
    hay.includes('chatgpt.com/codex')
  ) {
    return 'code'
  }
  return 'chat'
}

export function listSidebarFromDocument(
  doc: Document,
  selectors: SelectorSet,
  origin: string
): SidebarChat[] {
  const links = queryAll(doc, selectors.sidebarChat)
  const chats: SidebarChat[] = []
  const seen = new Set<string>()
  for (const link of links) {
    const anchor = link as HTMLAnchorElement
    const href = anchor.href || anchor.getAttribute('href') || ''
    if (!href) continue
    const url = href.startsWith('http') ? href : new URL(href, origin).toString()
    if (seen.has(url)) continue
    const title = textOf(anchor) || anchor.getAttribute('aria-label') || 'Untitled chat'
    if (!title || title.length > 200) continue
    seen.add(url)
    const projectEl = anchor.closest('[data-project-name], [data-testid*="project"]')
    const project =
      projectEl?.getAttribute('data-project-name') ||
      textOf(projectEl?.querySelector('span, div') ?? null) ||
      null
    chats.push({
      id: url,
      title,
      url,
      kind: classifyChat(url, title),
      project: project && project !== title ? project : null
    })
  }
  return chats
}

export function readHistoryFromDocument(doc: Document, selectors: SelectorSet): HistoryTurn[] {
  const users = queryAll(doc, selectors.userMessage)
  const assistants = queryAll(doc, selectors.assistantMessage)
  const turns: Array<HistoryTurn & { order: number }> = []
  const all = [...users, ...assistants]
  all.sort((a, b) => {
    const pos = a.compareDocumentPosition(b)
    if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1
    if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1
    return 0
  })
  const seen = new Set<Element>()
  for (const el of all) {
    if (seen.has(el)) continue
    if (el.parentElement && seen.has(el.parentElement)) continue
    seen.add(el)
    const content = textOf(el)
    if (!content) continue
    const isUser = users.includes(el) || Boolean(el.closest(selectors.userMessage.join(',')))
    turns.push({
      role: isUser ? 'user' : 'assistant',
      content,
      order: turns.length
    })
  }
  return turns.map(({ role, content }) => ({ role, content }))
}

export function setNativeValue(el: HTMLElement, text: string): void {
  el.focus()
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set
    setter?.call(el, text)
    el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
    return
  }
  const selection = el.ownerDocument.getSelection()
  const range = el.ownerDocument.createRange()
  range.selectNodeContents(el)
  selection?.removeAllRanges()
  selection?.addRange(range)
  const inserted = el.ownerDocument.execCommand?.('insertText', false, text)
  if (!inserted) {
    el.textContent = text
  }
  el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }))
}

export function latestAssistantText(doc: Document, selectors: SelectorSet): string {
  const nodes = queryAll(doc, selectors.assistantMessage)
  if (nodes.length === 0) return ''
  return textOf(nodes[nodes.length - 1])
}

export function isStreaming(doc: Document, selectors: SelectorSet): boolean {
  return Boolean(queryFirst(doc, selectors.stop))
}

export function mergeSelectorCatalog<T extends Record<string, SelectorSet>>(
  base: T,
  override: Partial<T> | null | undefined
): T {
  if (!override) return base
  const next = { ...base }
  for (const key of Object.keys(override) as Array<keyof T>) {
    const incoming = override[key]
    if (!incoming) continue
    next[key] = { ...base[key], ...incoming }
  }
  return next
}
