const LABELS = { chatgpt: 'ChatGPT', claude: 'Claude', grok: 'Grok' }

function statusCopy(status) {
  if (status === 'signed_in') return 'Signed in'
  if (status === 'verification_needed') return 'Verification needed'
  if (status === 'signed_out') return 'Sign in'
  return 'Unknown'
}

function setStatus(text) {
  document.getElementById('status').textContent = text
}

chrome.runtime.sendMessage({ type: 'relay-popup-status' }, (response) => {
  const statuses = response?.result?.statuses || []
  const connected = statuses.filter((item) => item.status === 'signed_in').length
  setStatus(connected ? `${connected} AI${connected === 1 ? '' : 's'} connected` : 'No AIs connected yet')
  const list = document.getElementById('providers')
  list.replaceChildren()
  for (const id of ['chatgpt', 'claude', 'grok']) {
    const item = statuses.find((entry) => entry.id === id)
    const li = document.createElement('li')
    const name = document.createElement('span')
    name.textContent = LABELS[id]
    const state = document.createElement('span')
    state.className = 'muted'
    state.textContent = statusCopy(item?.status)
    li.append(name, state)
    list.appendChild(li)
  }
})

chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
  const tab = tabs[0]
  const connect = document.getElementById('connect')
  if (!tab?.url) return
  let origin = ''
  try {
    origin = new URL(tab.url).origin
  } catch {
    return
  }
  chrome.runtime.sendMessage({ type: 'relay-origin-allowed', origin }, (response) => {
    if (response?.result) return
    connect.hidden = false
    connect.onclick = () => {
      chrome.permissions.request({ origins: [`${origin}/*`] }, (granted) => {
        if (!granted) {
          setStatus('Site permission was not granted')
          return
        }
        chrome.runtime.sendMessage({ type: 'relay-approve-origin', origin, tabId: tab.id }, (approve) => {
          if (approve?.ok === false) {
            setStatus(approve.error || 'Could not connect this site')
            return
          }
          connect.hidden = true
          setStatus('Relay site connected')
        })
      })
    }
  })
})

document.getElementById('open').addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'relay-open' })
  window.close()
})
