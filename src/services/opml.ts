import type { Category, Feed, OpmlFeed } from '@/types'

function attr(node: Element, name: string): string {
  const lower = name.toLowerCase()
  for (const candidate of Array.from(node.attributes)) {
    if (candidate.name.toLowerCase() === lower) return (candidate.value || '').trim()
  }
  return ''
}

function outlineCategory(node: Element, parentCategory: string): string {
  const explicit = attr(node, 'category')
  if (explicit) return explicit.split(',')[0].trim()
  return parentCategory
}

/** OPML 2.0 解析：支持文件夹 outline 作为分类，忽略非订阅节点。 */
export function parseOpml(xml: string): OpmlFeed[] {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  if (doc.querySelector('parsererror')) throw new Error('OPML 文件不是有效的 XML')
  if (!doc.documentElement || doc.documentElement.localName.toLowerCase() !== 'opml') {
    throw new Error('文件不是 OPML 格式')
  }

  const results: OpmlFeed[] = []
  const visit = (node: Element, category: string): void => {
    for (const child of Array.from(node.children)) {
      if (child.localName.toLowerCase() !== 'outline') continue
      const xmlUrl = attr(child, 'xmlUrl')
      const childCategory = outlineCategory(child, category)
      if (xmlUrl) {
        results.push({
          title: attr(child, 'title') || attr(child, 'text') || xmlUrl,
          xmlUrl,
          htmlUrl: attr(child, 'htmlUrl'),
          category: childCategory,
        })
      }
      const label = attr(child, 'title') || attr(child, 'text')
      visit(child, childCategory || (xmlUrl ? childCategory : label))
    }
  }

  const body = Array.from(doc.documentElement.children).find((n) => n.localName.toLowerCase() === 'body')
  if (body) visit(body, '')
  return results
}

function escapeXml(value: string): string {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

/** 按分类分组导出标准 OPML 2.0。 */
export function buildOpml(feeds: Feed[], categories: Category[]): string {
  const byCategory = new Map<string, Feed[]>()
  for (const feed of feeds) {
    const key = feed.categoryId || ''
    const list = byCategory.get(key) || []
    list.push(feed)
    byCategory.set(key, list)
  }

  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<opml version="2.0">',
    '  <head>',
    '    <title>Feed Hub Subscriptions</title>',
    `    <dateCreated>${new Date().toUTCString()}</dateCreated>`,
    '  </head>',
    '  <body>',
  ]

  for (const [categoryId, items] of byCategory) {
    const category = categories.find((c) => c.id === categoryId)
    const label = category?.name || ''
    lines.push(label ? `    <outline text="${escapeXml(label)}" title="${escapeXml(label)}">` : '    <outline>')
    for (const feed of items) {
      lines.push(`      <outline text="${escapeXml(feed.title)}" title="${escapeXml(feed.title)}" type="rss" xmlUrl="${escapeXml(feed.url)}" htmlUrl="${escapeXml(feed.siteUrl)}" />`)
    }
    lines.push('    </outline>')
  }

  lines.push('  </body>', '</opml>', '')
  return lines.join('\n')
}

export function downloadOpml(feeds: Feed[], categories: Category[]): void {
  const content = buildOpml(feeds, categories)
  const blob = new Blob([content], { type: 'application/xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = `feed-hub-subscriptions-${new Date().toISOString().slice(0, 10)}.opml`
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
