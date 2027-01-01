import { describe, expect, it } from 'vitest'
import { previewRoute, routeMessage } from '../electron/orchestrator/routing'

describe('sequential routing', () => {
  const enabled = ['chatgpt', 'claude', 'grok'] as const

  it('sends untagged messages to the primary AI', () => {
    expect(routeMessage({ text: 'Draft a launch plan', primary: 'claude', enabled: [...enabled] })).toEqual(['claude'])
  })

  it('routes tagged AIs sequentially in mention order', () => {
    expect(
      routeMessage({
        text: '@chatgpt make an idea. @grok validate it. @claude build it.',
        primary: 'chatgpt',
        enabled: [...enabled]
      })
    ).toEqual(['chatgpt', 'grok', 'claude'])
  })

  it('skips disabled members', () => {
    expect(
      routeMessage({
        text: '@claude then @grok',
        primary: 'chatgpt',
        enabled: ['chatgpt', 'grok']
      })
    ).toEqual(['grok'])
  })

  it('falls back to the first enabled member if primary is off', () => {
    expect(routeMessage({ text: 'hello', primary: 'claude', enabled: ['grok'] })).toEqual(['grok'])
  })

  it('previews the route', () => {
    expect(previewRoute({ text: 'hi', primary: 'chatgpt', enabled: [...enabled] })).toContain('ChatGPT')
    expect(previewRoute({ text: '@grok @claude', primary: 'chatgpt', enabled: [...enabled] })).toBe('Grok → Claude')
  })
})
