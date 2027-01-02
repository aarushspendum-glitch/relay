import type { RelayApi } from '../../shared/types'
import type { RelayWebApi } from '../../shared/web-types'
import { createWebRuntime } from './web-api'
import type { WebStore } from './web-store'

type RelayWindow = Window & {
  relay?: RelayApi
  relayWeb?: RelayWebApi
  __RELAY_APP__?: boolean
}

function relayWindow(): RelayWindow {
  return window as RelayWindow
}

export function isElectronRuntime(): boolean {
  const current = relayWindow().relay
  return Boolean(current) && current?.platform !== 'web'
}

export async function installWebRuntime(): Promise<WebStore | null> {
  if (typeof window === 'undefined') return null
  const current = relayWindow()
  if (current.relay && current.relay.platform !== 'web') return null
  current.__RELAY_APP__ = true
  const runtime = await createWebRuntime()
  current.relay = runtime.api
  current.relayWeb = runtime.web
  return runtime.store
}
