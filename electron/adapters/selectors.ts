import { lookup } from 'node:dns/promises'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { ProviderId } from '../../shared/types'
import { isPrivateIp, parseSelectorUrl } from '../../shared/selector-url'
import { mergeSelectorCatalog } from './dom'
import type { SelectorCatalog, SelectorSet } from './types'
import bundled from './selectors.json'

let catalog: SelectorCatalog = bundled as SelectorCatalog

export function getSelectorCatalog(): SelectorCatalog {
  return catalog
}

export function getSelectors(provider: ProviderId): SelectorSet {
  return catalog[provider]
}

export function loadBundledSelectors(): SelectorCatalog {
  try {
    const here = dirname(fileURLToPath(import.meta.url))
    const candidates = [
      join(here, 'selectors.json'),
      join(here, '../../electron/adapters/selectors.json'),
      join(process.resourcesPath || '', 'selectors.json')
    ]
    for (const path of candidates) {
      try {
        const parsed = JSON.parse(readFileSync(path, 'utf8')) as SelectorCatalog
        catalog = mergeSelectorCatalog(bundled as SelectorCatalog, parsed)
        return catalog
      } catch {
        // try next
      }
    }
  } catch {
    // keep bundled import
  }
  catalog = bundled as SelectorCatalog
  return catalog
}

export async function loadRemoteSelectors(url: string): Promise<SelectorCatalog> {
  if (!url.trim()) return catalog
  const parsedUrl = parseSelectorUrl(url)
  const local = parsedUrl.hostname === 'localhost' || parsedUrl.hostname === '127.0.0.1' || parsedUrl.hostname === '::1'
  if (!local) {
    const resolved = await lookup(parsedUrl.hostname, { all: true })
    if (resolved.some((item) => isPrivateIp(item.address))) {
      throw new Error('Selector URL must not target a private address')
    }
  }
  const response = await fetch(parsedUrl, { redirect: 'error' })
  if (!response.ok) throw new Error(`Selector download failed (${response.status})`)
  const parsed = (await response.json()) as Partial<SelectorCatalog>
  catalog = mergeSelectorCatalog(loadBundledSelectors(), parsed)
  return catalog
}

export function applySelectorOverride(override: Partial<SelectorCatalog>): SelectorCatalog {
  catalog = mergeSelectorCatalog(bundled as SelectorCatalog, override)
  return catalog
}
