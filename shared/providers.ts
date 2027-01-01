import type { ProviderId } from './types'

export const PROVIDER_META: Record<
  ProviderId,
  { label: string; short: string; homeUrl: string; origin: string; mention: string }
> = {
  chatgpt: {
    label: 'ChatGPT',
    short: 'GPT',
    homeUrl: 'https://chatgpt.com/',
    origin: 'https://chatgpt.com',
    mention: '@chatgpt'
  },
  claude: {
    label: 'Claude',
    short: 'Claude',
    homeUrl: 'https://claude.ai/new',
    origin: 'https://claude.ai',
    mention: '@claude'
  },
  grok: {
    label: 'Grok',
    short: 'Grok',
    homeUrl: 'https://grok.com/',
    origin: 'https://grok.com',
    mention: '@grok'
  }
}

export function isProviderId(value: string): value is ProviderId {
  return value === 'chatgpt' || value === 'claude' || value === 'grok'
}
