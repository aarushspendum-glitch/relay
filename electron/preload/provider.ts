import { ipcRenderer } from 'electron'

type SelectorSet = {
  composer: string[]
  send: string[]
  stop: string[]
  userMessage: string[]
  assistantMessage: string[]
  sidebarChat: string[]
  sidebarProject: string[]
  login: string[]
  verification: string[]
}

let selectors: SelectorSet | null = null
let writingUntil = 0
let lastAssistant = ''
let streamTimer: number | null = null
let quietTimer: number | null = null
let sawStop = false
let watching = false

function queryFirst(list: string[]): Element | null {
  for (const selector of list) {
    if (selector.includes(':has-text(')) continue
    try {
      const found = document.querySelector(selector)
      if (found) return found
    } catch {
      // ignore bad selectors
    }
  }
  return null
}

function queryAll(list: string[]): Element[] {
  const seen = new Set<Element>()
  const out: Element[] = []
  for (const selector of list) {
    if (selector.includes(':has-text(')) continue
    try {
      for (const el of Array.from(document.querySelectorAll(selector))) {
        if (!seen.has(el)) {
          seen.add(el)
          out.push(el)
        }
      }
    } catch {
      // ignore
    }
  }
  return out
}

function textOf(el: Element | null): string {
  return (el?.textContent || '').replace(/\u00a0/g, ' ').trim()
}

function setNativeValue(el: HTMLElement, text: string): void {
  el.focus()
  if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set
    setter?.call(el, text)
    el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }))
    el.dispatchEvent(new Event('change', { bubbles: true }))
    return
  }
  const selection = document.getSelection()
  const range = document.createRange()
  range.selectNodeContents(el)
  selection?.removeAllRanges()
  selection?.addRange(range)
  const inserted = document.execCommand('insertText', false, text)
  if (!inserted) el.textContent = text
  el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }))
}

function latestAssistant(): string {
  if (!selectors) return ''
  const nodes = queryAll(selectors.assistantMessage)
  if (!nodes.length) return ''
  return textOf(nodes[nodes.length - 1])
}

function stopVisible(): boolean {
  return Boolean(selectors && queryFirst(selectors.stop))
}

function detectAuth(): string {
  if (!selectors) return 'unknown'
  const href = location.href.toLowerCase()
  if (href.includes('challenge') || href.includes('captcha') || href.includes('verify')) {
    return 'verification_needed'
  }
  if (
    href.includes('/login') ||
    href.includes('/auth') ||
    href.includes('accounts.google.com') ||
    href.includes('appleid.apple.com')
  ) {
    return 'signed_out'
  }
  if (queryFirst(selectors.verification)) return 'verification_needed'
  const iframeChallenge = Array.from(document.querySelectorAll('iframe')).some((frame) =>
    /captcha|challenge|turnstile|cloudflare|verify/i.test(
      `${frame.getAttribute('src') || ''} ${frame.getAttribute('title') || ''}`
    )
  )
  if (iframeChallenge) return 'verification_needed'
  const body = (document.body?.innerText || document.body?.textContent || '').toLowerCase()
  if (body.includes('verify you are human') || body.includes('captcha') || body.includes('checking your browser')) {
    return 'verification_needed'
  }
  const login = Array.from(document.querySelectorAll('button, a')).some((el) =>
    /^(log in|sign in|sign up|continue with google|continue with apple)$/i.test((el.textContent || '').trim())
  )
  if (login) return 'signed_out'
  if (queryFirst(selectors.composer)) return 'signed_in'
  return 'unknown'
}

function listSidebar() {
  if (!selectors) return []
  const chats = []
  const seen = new Set<string>()
  for (const link of queryAll(selectors.sidebarChat)) {
    const anchor = link as HTMLAnchorElement
    const href = anchor.href || anchor.getAttribute('href') || ''
    if (!href || seen.has(href)) continue
    const title = textOf(anchor) || anchor.getAttribute('aria-label') || 'Untitled chat'
    seen.add(href)
    const hay = `${href} ${title}`.toLowerCase()
    const kind = hay.includes('codex') || hay.includes('/code/') ? 'code' : 'chat'
    chats.push({ id: href, title, url: href, kind, project: null })
  }
  return chats
}

function readHistory() {
  if (!selectors) return []
  const users = queryAll(selectors.userMessage)
  const assistants = queryAll(selectors.assistantMessage)
  const all = [...users, ...assistants]
  all.sort((a, b) => {
    const pos = a.compareDocumentPosition(b)
    if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1
    if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1
    return 0
  })
  const turns = []
  const seen = new Set<Element>()
  for (const el of all) {
    if (seen.has(el)) continue
    seen.add(el)
    const content = textOf(el)
    if (!content) continue
    turns.push({ role: users.includes(el) ? 'user' : 'assistant', content })
  }
  return turns
}

async function sendPrompt(text: string): Promise<void> {
  if (!selectors) throw new Error('Selectors not ready')
  writingUntil = Date.now() + 15_000
  const composer = queryFirst(selectors.composer) as HTMLElement | null
  if (!composer) throw new Error('Composer not found')
  setNativeValue(composer, text)
  await new Promise((resolve) => setTimeout(resolve, 80))
  const send = queryFirst(selectors.send) as HTMLButtonElement | null
  if (send && !send.disabled) send.click()
  else {
    composer.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true })
    )
  }
}

function emitChunk(): void {
  const text = latestAssistant()
  if (text && text !== lastAssistant) {
    lastAssistant = text
    ipcRenderer.send('provider:chunk', { text, url: location.href })
  }
  if (stopVisible()) sawStop = true
  if (quietTimer) window.clearTimeout(quietTimer)
  quietTimer = window.setTimeout(() => {
    const done = sawStop ? !stopVisible() : Boolean(lastAssistant)
    if (done && lastAssistant) {
      ipcRenderer.send('provider:complete', { text: lastAssistant, url: location.href })
      sawStop = false
    }
  }, 1400)
}

function startWatch(): void {
  if (watching) return
  watching = true
  const observer = new MutationObserver(() => {
    emitChunk()
    if (Date.now() < writingUntil) return
    const history = readHistory()
    const last = history[history.length - 1]
    if (last?.role === 'assistant' && last.content && last.content !== lastAssistant) {
      ipcRenderer.send('provider:external', { text: last.content, role: last.role, url: location.href })
    }
    if (last?.role === 'user' && last.content && Date.now() >= writingUntil) {
      ipcRenderer.send('provider:external', { text: last.content, role: last.role, url: location.href })
    }
  })
  observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true })
  streamTimer = window.setInterval(() => emitChunk(), 500)
}

ipcRenderer.on('provider:selectors', (_event, next: SelectorSet) => {
  selectors = next
  startWatch()
})

ipcRenderer.on('provider:detectAuth', () => {
  ipcRenderer.send('provider:detectAuth:result', detectAuth())
})
ipcRenderer.on('provider:listSidebar', () => {
  ipcRenderer.send('provider:listSidebar:result', listSidebar())
})
ipcRenderer.on('provider:readHistory', () => {
  ipcRenderer.send('provider:readHistory:result', readHistory())
})
ipcRenderer.on('provider:sendPrompt', async (_event, text: string) => {
  lastAssistant = ''
  sawStop = false
  await sendPrompt(text)
  ipcRenderer.send('provider:sendPrompt:result', true)
})
ipcRenderer.on('provider:url', () => {
  ipcRenderer.send('provider:url:result', location.href)
})

window.addEventListener('DOMContentLoaded', () => {
  ipcRenderer.send('provider:ready')
})
