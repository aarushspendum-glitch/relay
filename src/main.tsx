import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { installWebRuntime } from './runtime/install'
import './index.css'

async function boot() {
  if (!window.relay) {
    await installWebRuntime()
  }
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>
  )
}

void boot()
