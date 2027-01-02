/// <reference types="vite/client" />

import type { RelayApi } from '../shared/types'
import type { RelayRemoteApi, RelayWebApi } from '../shared/web-types'

declare global {
  interface Window {
    relay: RelayApi
    relayWeb?: RelayWebApi
    relayRemote?: RelayRemoteApi
    __RELAY_APP__?: boolean
  }
}

export {}
