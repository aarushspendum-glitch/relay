import type { ProviderId } from '../../shared/types'
import { mentionedProviders } from './mentions'

export interface RouteInput {
  text: string
  primary: ProviderId
  enabled: ProviderId[]
}

export function routeMessage(input: RouteInput): ProviderId[] {
  const enabled = new Set(input.enabled)
  const tagged = mentionedProviders(input.text).filter((provider) => enabled.has(provider))
  if (tagged.length > 0) return tagged
  if (enabled.has(input.primary)) return [input.primary]
  return input.enabled.slice(0, 1)
}

export function previewRoute(input: RouteInput): string {
  const targets = routeMessage(input)
  if (targets.length === 0) return 'No AI is enabled'
  if (targets.length === 1 && mentionedProviders(input.text).length === 0) {
    return `${label(targets[0])} replies`
  }
  return targets.map(label).join(' → ')
}

function label(provider: ProviderId): string {
  if (provider === 'chatgpt') return 'ChatGPT'
  if (provider === 'claude') return 'Claude'
  return 'Grok'
}
