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
      if (event.origin !== window.location.origin) return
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
        chrome.runtime.sendMessage({ type: 'relay-handshake' }, () => {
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

    chrome.runtime.onMessage.addListener((message) => {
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

  function waitForMarker(attempt) {
    if (isRelayPage()) {
      chrome.runtime.sendMessage({ type: 'relay-origin-allowed' }, (response) => {
        if (chrome.runtime.lastError || !response?.result) return
        activate()
      })
      return
    }
    if (attempt > 40) return
    setTimeout(() => waitForMarker(attempt + 1), 50)
  }

  waitForMarker(0)
})()
