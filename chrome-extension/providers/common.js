(() => {
  const queryFirst = (list) => {
    for (const selector of list || []) {
      if (String(selector).includes(':has-text(')) continue
      try {
        const found = document.querySelector(selector)
        if (found) return found
      } catch {
        // ignore invalid selectors
      }
    }
    return null
  }

  const queryAll = (list) => {
    const seen = new Set()
    const out = []
    for (const selector of list || []) {
      if (String(selector).includes(':has-text(')) continue
      try {
        for (const el of document.querySelectorAll(selector)) {
          if (!seen.has(el)) {
            seen.add(el)
            out.push(el)
          }
        }
      } catch {
        // ignore invalid selectors
      }
    }
    return out
  }

  const textOf = (el) => (el && el.textContent ? el.textContent.replace(/\u00a0/g, ' ').trim() : '')

  const setNativeValue = (el, text) => {
    el.focus()
    if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype
      const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set
      if (setter) setter.call(el, text)
      el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }))
      el.dispatchEvent(new Event('change', { bubbles: true }))
      return
    }
    const selection = document.getSelection()
    const range = document.createRange()
    range.selectNodeContents(el)
    selection && selection.removeAllRanges()
    selection && selection.addRange(range)
    const inserted = document.execCommand('insertText', false, text)
    if (!inserted) el.textContent = text
    el.dispatchEvent(new InputEvent('input', { bubbles: true, data: text, inputType: 'insertText' }))
  }

  function detectAuth(selectors) {
    const href = location.href.toLowerCase()
    if (href.includes('challenge') || href.includes('captcha') || href.includes('verify')) return 'verification_needed'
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
        (frame.getAttribute('src') || '') + ' ' + (frame.getAttribute('title') || '')
      )
    )
    if (iframeChallenge) return 'verification_needed'
    const body = (document.body && (document.body.innerText || document.body.textContent) || '').toLowerCase()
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

  function listSidebar(selectors) {
    const chats = []
    const seen = new Set()
    for (const link of queryAll(selectors.sidebarChat)) {
      const href = link.href || link.getAttribute('href') || ''
      if (!href || seen.has(href)) continue
      const title = textOf(link) || link.getAttribute('aria-label') || 'Untitled chat'
      seen.add(href)
      const hay = (href + ' ' + title).toLowerCase()
      const kind = hay.includes('codex') || hay.includes('/code/') ? 'code' : 'chat'
      chats.push({ id: href, title, url: href, kind, project: null })
    }
    return chats
  }

  function readHistory(selectors) {
    const users = queryAll(selectors.userMessage)
    const assistants = queryAll(selectors.assistantMessage)
    const all = users.concat(assistants)
    all.sort((a, b) => {
      const pos = a.compareDocumentPosition(b)
      if (pos & Node.DOCUMENT_POSITION_FOLLOWING) return -1
      if (pos & Node.DOCUMENT_POSITION_PRECEDING) return 1
      return 0
    })
    const turns = []
    const seen = new Set()
    for (const el of all) {
      if (seen.has(el)) continue
      seen.add(el)
      const content = textOf(el)
      if (!content) continue
      turns.push({ role: users.includes(el) ? 'user' : 'assistant', content })
    }
    return turns
  }

  async function sendPrompt(selectors, text) {
    const composer = queryFirst(selectors.composer)
    if (!composer) throw new Error('Composer not found')
    setNativeValue(composer, text)
    await new Promise((resolve) => setTimeout(resolve, 90))
    const send = queryFirst(selectors.send)
    if (send && !send.disabled) send.click()
    else composer.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, cancelable: true }))
    return true
  }

  function latestAssistant(selectors) {
    const nodes = queryAll(selectors.assistantMessage)
    const stop = queryFirst(selectors.stop)
    return { text: nodes.length ? textOf(nodes[nodes.length - 1]) : '', streaming: Boolean(stop) }
  }

  self.RelayProviderPage = {
    detectAuth,
    listSidebar,
    readHistory,
    sendPrompt,
    latestAssistant
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || message.target !== 'relay-provider') return
    const selectors = (self.RELAY_SELECTORS && self.RELAY_SELECTORS[message.provider]) || {}
    Promise.resolve()
      .then(async () => {
        if (message.action === 'detectAuth') return detectAuth(selectors)
        if (message.action === 'listSidebar') return listSidebar(selectors)
        if (message.action === 'readHistory') return readHistory(selectors)
        if (message.action === 'sendPrompt') return sendPrompt(selectors, message.prompt || '')
        if (message.action === 'latestAssistant') return latestAssistant(selectors)
        if (message.action === 'ping') return { ok: true, href: location.href }
        throw new Error('Unknown provider action')
      })
      .then((result) => sendResponse({ ok: true, result }))
      .catch((error) => sendResponse({ ok: false, error: error instanceof Error ? error.message : String(error) }))
    return true
  })
})()
