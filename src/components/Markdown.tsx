import { useMemo } from 'react'
import { renderMarkdown } from './renderMarkdown'

export { renderMarkdown }

export function Markdown({ text }: { text: string }) {
  const html = useMemo(() => renderMarkdown(text), [text])
  return (
    <div
      className="markdown"
      dangerouslySetInnerHTML={{ __html: html }}
      onClick={(event) => {
        const target = event.target as HTMLElement
        const button = target.closest('[data-copy]') as HTMLElement | null
        if (!button) return
        const block = button.closest('.code-block')
        const code = block?.querySelector('code')?.textContent ?? ''
        void navigator.clipboard.writeText(code)
        button.setAttribute('data-copied', '1')
        window.setTimeout(() => button.removeAttribute('data-copied'), 1200)
      }}
    />
  )
}
