import DOMPurify from 'dompurify'

const ALLOWED_TAGS = [
  'p', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'blockquote', 'pre', 'code',
  'ul', 'ol', 'li', 'dl', 'dt', 'dd', 'strong', 'b', 'em', 'i', 'u', 's', 'sub', 'sup',
  'a', 'img', 'figure', 'figcaption', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
  'div', 'span', 'small', 'details', 'summary',
]

const ALLOWED_ATTR = ['href', 'src', 'alt', 'title', 'width', 'height', 'loading', 'colspan', 'rowspan', 'lang', 'dir']

let hooksInstalled = false

function installHooks(): void {
  if (hooksInstalled) return
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (!(node instanceof Element)) return
    if (node.tagName === 'A') {
      node.setAttribute('target', '_blank')
      node.setAttribute('rel', 'noopener noreferrer nofollow')
    }
    if (node.tagName === 'IMG') {
      node.setAttribute('loading', 'lazy')
      node.setAttribute('referrerpolicy', 'no-referrer')
      const src = node.getAttribute('src') || ''
      if (!/^https?:\/\//i.test(src)) node.removeAttribute('src')
    }
  })
  hooksInstalled = true
}

/** 外部 HTML 必须经过此函数后才允许 v-html 渲染。 */
export function sanitizeHtml(html: string): string {
  if (!html) return ''
  installHooks()
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'svg', 'math', 'link', 'meta'],
    FORBID_ATTR: ['style', 'srcset', 'formaction'],
    ALLOW_DATA_ATTR: false,
  })
}

/** 生成信息流摘要用的纯文本。 */
export function htmlToText(html: string, limit = 260): string {
  if (!html) return ''
  const div = document.createElement('div')
  div.innerHTML = sanitizeHtml(html)
  const text = (div.textContent || '').replace(/\s+/g, ' ').trim()
  return text.length > limit ? `${text.slice(0, limit)}…` : text
}
