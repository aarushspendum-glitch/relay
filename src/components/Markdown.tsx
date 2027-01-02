import { useMemo } from 'react'
import { marked } from 'marked'

marked.setOptions({ gfm: true, breaks: true })

const KEYWORDS =
  /\b(const|let|var|function|return|if|else|for|while|import|from|export|async|await|class|new|try|catch|throw|typeof|interface|type|extends|true|false|null|undefined)\b/g

export function Markdown({ text }: { text: string }) {
  const html = useMemo(() => enhance(sanitize(marked.parse(text || '', { async: false }) as string)), [text])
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

function sanitize(html: string): string {
  return html
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/\son\w+="[^"]*"/gi, '')
    .replace(/\son\w+='[^']*'/gi, '')
}

function enhance(html: string): string {
  return html.replace(/<pre><code(?: class="language-([^"]*)")?>([\s\S]*?)<\/code><\/pre>/g, (_m, lang, code) => {
    const language = (lang || 'text').replace(/^language-/, '')
    const filename = language === 'js' || language === 'javascript' ? 'timer.js' : `${language || 'code'}`
    const highlighted = highlight(code, language)
    return `<div class="code-block"><div class="code-head"><span class="code-lang">${escapeHtml(language.toUpperCase())}</span><span class="code-file">${escapeHtml(filename)}</span><button type="button" class="code-copy" data-copy="1" aria-label="Copy code"><svg width="14" height="14" viewBox="0 0 16 16" fill="none"><rect x="5.2" y="5.2" width="7.2" height="7.2" rx="1.3" stroke="currentColor" stroke-width="1.3"/><path d="M3.6 10.4V4.4A1.2 1.2 0 0 1 4.8 3.2h6" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg></button></div><pre><code>${highlighted}</code></pre></div>`
  })
}

function highlight(code: string, language: string): string {
  if (!/^(js|javascript|ts|typescript|jsx|tsx)$/.test(language)) return code
  return code.replace(KEYWORDS, '<span class="tok-kw">$1</span>')
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}
