const ALLOWED_TAGS = new Set([
  'p',
  'br',
  'strong',
  'em',
  'b',
  'i',
  'code',
  'pre',
  'h1',
  'h2',
  'h3',
  'ul',
  'ol',
  'li',
  'a',
  'blockquote',
  'hr',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'span',
  'div'
])

const ALLOWED_ATTRS = new Set(['href', 'class', 'data-copy', 'aria-label', 'type', 'rel', 'target'])

export function sanitizeHtml(html: string): string {
  return html.replace(/<\/?([a-zA-Z0-9-]+)([^>]*)>/g, (full, rawTag: string, rawAttrs: string) => {
    const tag = rawTag.toLowerCase()
    if (!ALLOWED_TAGS.has(tag)) return ''
    if (full.startsWith('</')) return `</${tag}>`
    const attrs = sanitizeAttrs(tag, rawAttrs)
    const selfClosing = full.endsWith('/>') || tag === 'br' || tag === 'hr'
    return selfClosing ? `<${tag}${attrs}>` : `<${tag}${attrs}>`
  })
}

function sanitizeAttrs(tag: string, rawAttrs: string): string {
  const kept: string[] = []
  const attrRe = /([^\s=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g
  let match: RegExpExecArray | null
  while ((match = attrRe.exec(rawAttrs))) {
    const name = match[1].toLowerCase()
    if (name.startsWith('on') || !ALLOWED_ATTRS.has(name)) continue
    const value = match[2] ?? match[3] ?? match[4] ?? ''
    if (name === 'href' && !isSafeHref(value)) continue
    if (name === 'target' && value !== '_blank') continue
    kept.push(`${name}="${escapeAttr(value)}"`)
  }
  if (tag === 'a' && !kept.some((item) => item.startsWith('rel='))) kept.push('rel="noreferrer noopener"')
  return kept.length ? ` ${kept.join(' ')}` : ''
}

function isSafeHref(value: string): boolean {
  const trimmed = value.trim()
  if (!trimmed || trimmed.startsWith('#')) return true
  try {
    const url = new URL(trimmed, 'https://relay.invalid')
    return url.protocol === 'http:' || url.protocol === 'https:' || url.protocol === 'mailto:'
  } catch {
    return false
  }
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
}
