/** @vitest-environment jsdom */
import { describe, expect, it } from 'vitest'
import {
  detectAuthFromDocument,
  isStreaming,
  latestAssistantText,
  listSidebarFromDocument,
  mergeSelectorCatalog,
  queryFirst,
  readHistoryFromDocument,
  setNativeValue
} from '../electron/adapters/dom'
import type { SelectorCatalog, SelectorSet } from '../electron/adapters/types'
import bundled from '../electron/adapters/selectors.json'

const chatgpt = (bundled as SelectorCatalog).chatgpt

function mount(html: string) {
  document.body.innerHTML = html
}

describe('adapter selector fallback and streaming lifecycle', () => {
  it('uses the first matching fallback selector', () => {
    mount('<div class="ProseMirror" contenteditable="true">hi</div>')
    const found = queryFirst(document, chatgpt.composer)
    expect(found?.classList.contains('ProseMirror')).toBe(true)
  })

  it('detects signed-in, signed-out, and verification states', () => {
    mount('<div id="prompt-textarea"></div>')
    expect(detectAuthFromDocument(document, chatgpt, 'https://chatgpt.com/')).toBe('signed_in')
    mount('<button>Log in</button>')
    expect(detectAuthFromDocument(document, chatgpt, 'https://chatgpt.com/')).toBe('signed_out')
    mount('<textarea></textarea><button>Sign in</button>')
    expect(detectAuthFromDocument(document, chatgpt, 'https://grok.com/')).toBe('signed_out')
    mount('<div>Verify you are human</div>')
    expect(detectAuthFromDocument(document, chatgpt, 'https://chatgpt.com/')).toBe('verification_needed')
    mount('<iframe title="Cloudflare challenge" src="https://challenges.cloudflare.com/cdn-cgi/challenge"></iframe>')
    expect(detectAuthFromDocument(document, chatgpt, 'https://chatgpt.com/')).toBe('verification_needed')
  })

  it('lists sidebar chats and classifies Codex links', () => {
    mount(`
      <nav>
        <a href="https://chatgpt.com/c/abc">Launch notes</a>
        <a href="https://chatgpt.com/codex/xyz">Fix parser</a>
      </nav>
    `)
    const chats = listSidebarFromDocument(document, chatgpt, 'https://chatgpt.com')
    expect(chats).toHaveLength(2)
    expect(chats[1]?.kind).toBe('code')
  })

  it('reads visible history in document order', () => {
    mount(`
      <div data-message-author-role="user">Hello</div>
      <div data-message-author-role="assistant">Hi there</div>
    `)
    expect(readHistoryFromDocument(document, chatgpt)).toEqual([
      { role: 'user', content: 'Hello' },
      { role: 'assistant', content: 'Hi there' }
    ])
  })

  it('inserts prompt text into textarea and contenteditable composers', () => {
    mount('<textarea id="prompt-textarea"></textarea>')
    const textarea = document.querySelector('textarea') as HTMLTextAreaElement
    setNativeValue(textarea, 'Delta prompt')
    expect(textarea.value).toBe('Delta prompt')

    mount('<div id="prompt-textarea" contenteditable="true"></div>')
    const editable = document.querySelector('#prompt-textarea') as HTMLElement
    setNativeValue(editable, 'Claude prompt')
    expect(editable.textContent).toContain('Claude prompt')
  })

  it('tracks stop-button streaming lifecycle and latest assistant text', () => {
    mount(`
      <div data-message-author-role="assistant">Partial</div>
      <button data-testid="stop-button">Stop</button>
    `)
    expect(isStreaming(document, chatgpt)).toBe(true)
    expect(latestAssistantText(document, chatgpt)).toBe('Partial')
    document.querySelector('[data-testid="stop-button"]')?.remove()
    const assistant = document.querySelector('[data-message-author-role="assistant"]')
    if (assistant) assistant.textContent = 'Complete answer'
    expect(isStreaming(document, chatgpt)).toBe(false)
    expect(latestAssistantText(document, chatgpt)).toBe('Complete answer')
  })

  it('merges remote selector overrides without dropping fallbacks', () => {
    const override: Partial<SelectorCatalog> = {
      chatgpt: { composer: ['#custom-composer'] } as SelectorSet
    }
    const merged = mergeSelectorCatalog(bundled as SelectorCatalog, override)
    expect(merged.chatgpt.composer[0]).toBe('#custom-composer')
    expect(merged.claude.composer.length).toBeGreaterThan(0)
  })
})
