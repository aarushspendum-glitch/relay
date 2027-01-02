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
  const list = document.getElementById('providers')
  list.innerHTML = ''
  for (const id of ['chatgpt', 'claude', 'grok']) {
    const item = statuses.find((entry) => entry.id === id)
    const li = document.createElement('li')
    li.innerHTML = `<span>${LABELS[id]}</span><span class="muted">${statusCopy(item?.status)}</span>`
    list.appendChild(li)
  }
})

document.getElementById('open').addEventListener('click', () => {
  chrome.runtime.sendMessage({ type: 'relay-open' })
  window.close()
})
