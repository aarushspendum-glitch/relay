(() => {
  const VERSION = 1
  const WEB = 'relay-web'
  const EXT = 'relay-extension'

  function isRelayPage() {
    try {
      if (window.__RELAY_APP__) return true
      return Boolean(document.querySelector('meta[name="relay-app"]'))
    } catch {
      return false
    }
  }

  function post(message) {
    window.postMessage(message, window.location.origin)
  }

  function ack() {
    post({
      source: EXT,
      type: 'handshake-ack',
      version: VERSION,
      ok: true,
      capabilities: [
        'ping',
        'getStatuses',
        'showProvider',
        'hideProvider',
        'focusProvider',
        'listSidebarChats',
        'readHistory',
        'openThread',
        'sendAndStream',
        'resetSession'
      ]
    })
  }

  function activate() {
    if (window.__RELAY_BRIDGE__) return
    window.__RELAY_BRIDGE__ = true
    post({ source: EXT, type: 'ready', version: VERSION, ok: true })

    window.addEventListener('message', (event) => {
      if (event.source !== window) return
      const data = event.data
      if (!data || data.source !== WEB) return
      if (data.type === 'handshake') {
        if (data.version !== VERSION) {
          post({
            source: EXT,
            type: 'handshake-ack',
            version: VERSION,
            ok: false,
            error: 'Unsupported Relay extension protocol version'
          })
          return
        }
        chrome.runtime.sendMessage({ type: 'relay-handshake', origin: location.origin }, () => {
          ack()
        })
        return
      }
      if (data.type !== 'request' || !data.id || !data.method) return
      if (data.version !== VERSION) {
        post({
          source: EXT,
          type: 'response',
          version: VERSION,
          id: data.id,
          ok: false,
          error: 'Unsupported Relay extension protocol version'
        })
        return
      }
      chrome.runtime.sendMessage(
        { type: 'relay-request', id: data.id, method: data.method, payload: data.payload },
        (response) => {
          const error = chrome.runtime.lastError?.message
          post({
            source: EXT,
            type: 'response',
            version: VERSION,
            id: data.id,
            ok: !error && response?.ok !== false,
            result: response?.result,
            error: error || response?.error
          })
        }
      )
    })

    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message?.type === 'relay-remote-rpc') {
        const timer = setTimeout(() => sendResponse({ ok: false, error: 'Relay page timed out' }), 180000)
        const onResult = (event) => {
          const data = event.data
          if (!data || data.source !== WEB || data.type !== 'remote-rpc-result' || data.id !== message.id) return
          clearTimeout(timer)
          window.removeEventListener('message', onResult)
          sendResponse({ ok: data.ok !== false, result: data.result, error: data.error })
        }
        window.addEventListener('message', onResult)
        post({
          source: EXT,
          type: 'remote-rpc',
          id: message.id,
          method: message.method,
          payload: message.payload
        })
        return true
      }
      if (!message || message.type !== 'relay-event') return
      post({
        source: EXT,
        type: 'event',
        version: VERSION,
        id: message.id,
        event: message.event,
        payload: message.payload
      })
    })
  }

  function originAllowed() {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage({ type: 'relay-origin-check', origin: location.origin }, (response) => {
          resolve(Boolean(response?.ok && response.result?.allowed))
        })
      } catch {
        resolve(false)
      }
    })
  }

  function waitForMarker(attempt) {
    if (isRelayPage()) {
      void originAllowed().then((allowed) => {
        if (allowed) activate()
      })
      return
    }
    if (attempt > 40) return
    setTimeout(() => waitForMarker(attempt + 1), 50)
  }

  waitForMarker(0)
})()
