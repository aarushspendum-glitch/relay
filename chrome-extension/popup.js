const LABELS = { chatgpt: 'ChatGPT', claude: 'Claude', grok: 'Grok' }

function statusCopy(status) {
  if (status === 'signed_in') return 'Signed in'
  if (status === 'verification_needed') return 'Verification needed'
  if (status === 'signed_out') return 'Sign in'
  return 'Unknown'
}

chrome.runtime.sendMessage({ type: 'relay-popup-status' }, (response) => {
  const statuses = response?.result?.statuses || []
  const connected = statuses.filter((item) => item.status === 'signed_in').length
  document.getElementById('status').textContent = connected ? `${connected} AI${connected === 1 ? '' : 's'} connected` : 'No AIs connected yet'
  const origin = response?.result?.relayOrigin || ''
  const serverInput = document.getElementById('server-url')
  if (origin && !serverInput.value) serverInput.value = origin
  const list = document.getElementById('providers')
  list.innerHTML = ''
  for (const id of ['chatgpt', 'claude', 'grok']) {
    const item = statuses.find((entry) => entry.id === id)
    const li = document.createElement('li')
    li.innerHTML = `<span>${LABELS[id]}</span><span class="muted">${statusCopy(item?.status)}</span>`
    list.appendChild(li)
  }
})

function renderRemote(session) {
  const on = Boolean(session)
  document.getElementById('remote-state').textContent = on ? 'On' : 'Off'
  document.getElementById('remote-toggle').textContent = on ? 'Disconnect phone' : 'Connect Phone'
  const box = document.getElementById('pair-box')
  box.hidden = !on
  if (!session) return
  document.getElementById('server-url').value = session.serverUrl
  document.getElementById('pair-code').textContent = session.pairingCode
  document.getElementById('pair-link').href = session.pairingUrl
  document.getElementById('pair-qr').src = `${session.serverUrl}/api/bridge/qr.svg?text=${encodeURIComponent(session.pairingUrl)}`
}

chrome.runtime.sendMessage({ type: 'relay-remote-status' }, (response) => {
  renderRemote(response?.result?.session || null)
})

document.getElementById('remote-toggle').addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'relay-remote-status' }, (response) => {
    const session = response?.result?.session
    if (session) {
      chrome.runtime.sendMessage({ type: 'relay-remote-stop' }, () => renderRemote(null))
      return
    }
    const serverUrl = document.getElementById('server-url').value.trim()
    chrome.runtime.sendMessage({ type: 'relay-remote-start', serverUrl }, (started) => {
      if (!started?.ok) {
        document.getElementById('remote-state').textContent = started?.error || 'Could not connect'
        return
      }
      renderRemote(started.result)
    })
  })
})

document.getElementById('allow-site').addEventListener('click', () => {
  const typed = document.getElementById('server-url').value.trim()
  const finish = (origin) => {
    chrome.runtime.sendMessage({ type: 'relay-allow-origin', origin }, (response) => {
      document.getElementById('status').textContent = response?.ok
        ? 'Relay is allowed on this site'
        : response?.error || 'Could not allow this site'
    })
  }
  if (typed) {
    finish(typed)
    return
  }
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    finish(tabs[0]?.url || '')
  })
})

document.getElementById('open').addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'relay-open' })
  window.close()
})
