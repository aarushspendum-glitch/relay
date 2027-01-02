import DOMPurify from 'dompurify'

const ALLOWED_TAGS = [
  'a',
  'blockquote',
  'br',
  'button',
  'code',
  'div',
  'em',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'hr',
  'li',
  'ol',
  'p',
  'path',
  'pre',
  'rect',
  'span',
  'strong',
  'svg',
  'table',
  'tbody',
  'td',
  'th',
  'thead',
  'tr',
  'ul'
]

const ALLOWED_ATTR = [
  'aria-label',
  'class',
  'd',
  'data-copy',
  'data-copied',
  'fill',
  'height',
  'href',
  'rel',
  'rx',
  'stroke',
  'stroke-linecap',
  'stroke-width',
  'target',
  'title',
  'type',
  'viewBox',
  'width',
  'x',
  'y'
]

export function sanitizeHtml(html: string): string {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
    FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form', 'input', 'link', 'meta', 'style'],
    FORBID_ATTR: ['style', 'src', 'srcset'],
    ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto):|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i
  })
}
