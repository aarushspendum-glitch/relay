/// <reference types="vite/client" />

import type { RelayApi } from '../shared/types'
import type { RelayWebApi } from '../shared/web-types'

declare global {
  interface Window {
    relay: RelayApi
    relayWeb?: RelayWebApi
    __RELAY_APP__?: boolean
  }
}

export {}
