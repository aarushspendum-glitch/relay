import type { ProviderId } from '../../shared/types'
import { PROVIDER_META } from '../../shared/providers'
import type { ProviderAdapter } from './types'

export { getSelectors, getSelectorCatalog, loadBundledSelectors, loadRemoteSelectors } from './selectors'
export type { ProviderAdapter, SelectorCatalog, SelectorSet } from './types'

export function adapterMeta(id: ProviderId): Pick<ProviderAdapter, 'id' | 'origin' | 'homeUrl'> {
  return {
    id,
    origin: PROVIDER_META[id].origin,
    homeUrl: PROVIDER_META[id].homeUrl
  }
}
