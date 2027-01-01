import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { ProviderId } from '../../shared/types'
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
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Selector download failed (${response.status})`)
  const parsed = (await response.json()) as Partial<SelectorCatalog>
  catalog = mergeSelectorCatalog(loadBundledSelectors(), parsed)
  return catalog
}

export function applySelectorOverride(override: Partial<SelectorCatalog>): SelectorCatalog {
  catalog = mergeSelectorCatalog(bundled as SelectorCatalog, override)
  return catalog
}
