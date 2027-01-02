import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { installWebRuntime } from './runtime/install'
import { attachRemoteSession } from './runtime/remote-session'
import './index.css'

async function boot() {
  let store = null
  if (!window.relay) {
    store = await installWebRuntime()
  }
  await attachRemoteSession({ store })
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>
  )
}

void boot()
