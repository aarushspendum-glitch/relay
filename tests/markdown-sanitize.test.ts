/**
 * @vitest-environment jsdom
 */
import { describe, expect, it } from 'vitest'
import { renderMarkdown } from '../src/components/renderMarkdown'

describe('markdown sanitization', () => {
  it('keeps ordinary formatting', () => {
    const html = renderMarkdown('Hello **Relay** and `code`')
    expect(html).toContain('<strong>Relay</strong>')
    expect(html).toContain('<code>code</code>')
  })

  it('strips scripts, event handlers, and javascript URLs', () => {
    const html = renderMarkdown(
      '<img src=x onerror=alert(1)><script>alert(1)</script>[xss](javascript:alert(1))<a href="https://example.com" onclick="alert(1)">ok</a>'
    )
    const root = document.createElement('div')
    root.innerHTML = html
    expect(root.querySelector('script')).toBeNull()
    expect(root.querySelector('img')).toBeNull()
    expect(root.querySelector('[onerror], [onclick]')).toBeNull()
    expect(
      Array.from(root.querySelectorAll('a')).some((link) => (link.getAttribute('href') || '').startsWith('javascript:'))
    ).toBe(false)
    expect(html).toContain('https://example.com')
  })
})
