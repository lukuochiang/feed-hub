import { XMLParser } from 'fast-xml-parser'
import { ProxyError } from './security'

export type FeedFormat = 'rss2' | 'rss1' | 'atom' | 'json'
export type SourceType = 'rss' | 'json' | 'github' | 'youtube'

export interface NormalizedFeedInfo {
  title: string
  description: string
  siteUrl: string
}

export interface NormalizedArticle {
  guid: string
  title: string
  link: string
  description: string
  content: string
  author: string
  publishedAt: number | null
  imageUrl: string
  enclosureUrl: string
}

export interface ParsedFeed {
  feed: NormalizedFeedInfo
  items: NormalizedArticle[]
  format: FeedFormat
  sourceType: SourceType
  fetchedAt: number
}

const MAX_ITEMS = 100

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  cdataPropName: '__cdata',
  trimValues: true,
  parseTagValue: false,
  parseAttributeValue: false,
  // 大型 Atom 订阅的正文含大量转义实体，默认 1000 次展开上限会误伤正常内容。
  processEntities: {
    enabled: true,
    maxTotalExpansions: 20_000,
    maxEntityCount: 20_000,
    maxExpandedLength: 2_000_000,
  },
  isArray: (name: string) => [
    'item', 'entry', 'link', 'author', 'contributor', 'category',
    'media:content', 'media:thumbnail', 'media:group',
  ].includes(name),
})

type Obj = Record<string, any>

function asObject(value: unknown): Obj {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Obj : {}
}

function toArray(value: unknown): Obj[] {
  if (Array.isArray(value)) return value.map(asObject)
  if (value && typeof value === 'object') return [asObject(value)]
  return []
}

function firstObject(value: unknown): Obj {
  return Array.isArray(value) ? asObject(value[0]) : asObject(value)
}

function textOf(value: unknown): string {
  if (value == null) return ''
  if (typeof value === 'string') return value.trim()
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (Array.isArray(value)) return value.map(textOf).filter(Boolean).join(' ').trim()
  if (typeof value === 'object') {
    const obj = value as Obj
    return textOf(obj['#text'] ?? obj.__cdata ?? obj.content ?? obj.name ?? obj.email ?? '')
  }
  return ''
}

function httpUrl(value: string): string {
  const trimmed = value.trim()
  return /^https?:\/\//i.test(trimmed) ? trimmed : ''
}

function linkOf(value: unknown): string {
  for (const candidate of Array.isArray(value) ? value : [value]) {
    if (typeof candidate === 'string') {
      const url = httpUrl(candidate)
      if (url) return url
      continue
    }
    const obj = asObject(candidate)
    const href = httpUrl(textOf(obj['@_href']))
    if (href) return href
    const inner = httpUrl(textOf(candidate))
    if (inner) return inner
  }
  return ''
}

function atomLink(value: unknown, preferredRel?: string): string {
  const links = Array.isArray(value) ? value : [value]
  if (preferredRel) {
    for (const link of links) {
      const obj = asObject(link)
      if (textOf(obj['@_rel']) === preferredRel) {
        const href = httpUrl(textOf(obj['@_href']))
        if (href) return href
      }
    }
  }
  for (const link of links) {
    const obj = asObject(link)
    const rel = textOf(obj['@_rel'])
    if (rel && rel !== 'alternate' && rel !== 'enclosure' && rel !== 'image') continue
    const href = httpUrl(textOf(obj['@_href']))
    if (href) return href
  }
  return linkOf(value)
}

export function parseDateValue(value: unknown): number | null {
  const raw = textOf(value)
  if (!raw) return null
  const numeric = Number(raw)
  if (Number.isFinite(numeric) && numeric > 0) return numeric > 1e12 ? numeric : numeric * 1000
  const parsed = Date.parse(raw)
  return Number.isFinite(parsed) ? parsed : null
}

function mediaUrl(value: unknown): string {
  for (const candidate of toArray(value)) {
    const url = httpUrl(textOf(candidate['@_url']))
    if (url) return url
  }
  return ''
}

function imageFromHtml(html: string): string {
  return httpUrl(/<img[^>]+src=["']([^"']+)["']/i.exec(html)?.[1] || '')
}

function finishItem(raw: Partial<NormalizedArticle>, fallbackGuid: string): NormalizedArticle {
  const description = raw.description || ''
  const content = raw.content || description
  return {
    guid: raw.guid || fallbackGuid,
    title: raw.title || '（无标题）',
    link: raw.link || '',
    description,
    content,
    author: raw.author || '',
    publishedAt: raw.publishedAt ?? null,
    imageUrl: raw.imageUrl || imageFromHtml(content),
    enclosureUrl: raw.enclosureUrl || '',
  }
}

function mapRss2(item: Obj): NormalizedArticle {
  const link = linkOf(item.link) || linkOf(item['atom:link'])
  const description = textOf(item.description) || textOf(item['media:description'])
  const content = textOf(item['content:encoded']) || textOf(item.content) || description
  return finishItem({
    title: textOf(item.title),
    link,
    description,
    content,
    author: textOf(item['dc:creator']) || textOf(item.author),
    publishedAt: parseDateValue(textOf(item.pubDate) || textOf(item['dc:date']) || textOf(item['atom:updated'])),
    guid: textOf(item.guid) || link,
    imageUrl: mediaUrl(item['media:thumbnail'])
      || mediaUrl(item['media:content'])
      || (httpUrl(textOf(asObject(item.enclosure)['@_url'])) || ''),
    enclosureUrl: httpUrl(textOf(asObject(item.enclosure)['@_url'])),
  }, link || `${textOf(item.title)}-${description.slice(0, 40)}`)
}

function mapRss1(item: Obj): NormalizedArticle {
  const link = linkOf(item.link) || httpUrl(textOf(item['@_rdf:about']))
  const description = textOf(item.description) || textOf(item['dc:description'])
  const content = textOf(item['content:encoded']) || description
  return finishItem({
    title: textOf(item.title) || textOf(item['dc:title']),
    link,
    description,
    content,
    author: textOf(item['dc:creator']),
    publishedAt: parseDateValue(textOf(item['dc:date']) || textOf(item.date)),
    guid: link || textOf(item['@_rdf:about']),
  }, link || textOf(item.title))
}

/** 根据订阅地址识别来源类型，前端据此展示来源图标并统一映射文章。 */
export function sourceTypeForUrl(rawUrl: string): SourceType {
  try {
    const url = new URL(rawUrl)
    const host = url.hostname.toLowerCase().replace(/^www\./, '')
    const path = url.pathname.toLowerCase()
    if (host === 'youtube.com' || host === 'm.youtube.com' || host.endsWith('.youtube.com')) return 'youtube'
    if ((host === 'github.com' || host.endsWith('.github.com'))
      && (path.endsWith('.atom') || path.includes('/releases') || path.includes('/commits'))) return 'github'
    return 'rss'
  } catch {
    return 'rss'
  }
}

function mapYouTubeEntry(entry: Obj, feedAuthor: unknown): NormalizedArticle {
  const videoId = textOf(entry['yt:videoId'])
  const group = firstObject(entry['media:group'])
  const link = atomLink(entry.link, 'alternate')
    || (videoId ? `https://www.youtube.com/watch?v=${videoId}` : '')
  return finishItem({
    title: textOf(entry.title),
    link,
    description: textOf(group['media:description']) || textOf(entry.summary),
    content: textOf(entry.content) || textOf(group['media:description']) || textOf(entry.summary),
    author: textOf(entry.author) || textOf(feedAuthor),
    publishedAt: parseDateValue(textOf(entry.published) || textOf(entry.updated)),
    guid: videoId ? `youtube:${videoId}` : textOf(entry.id) || link,
    imageUrl: mediaUrl(group['media:thumbnail']) || mediaUrl(entry['media:thumbnail']),
  }, link || videoId)
}

function mapAtom(entry: Obj, feedAuthor: unknown): NormalizedArticle {
  const link = atomLink(entry.link, 'alternate') || atomLink(entry.link)
  const summary = textOf(entry.summary)
  const content = textOf(entry.content) || summary
  return finishItem({
    title: textOf(entry.title),
    link,
    description: summary || content,
    content,
    author: textOf(entry.author) || textOf(feedAuthor),
    publishedAt: parseDateValue(textOf(entry.published) || textOf(entry.updated)),
    guid: textOf(entry.id) || link,
    imageUrl: atomLink(entry.link, 'image') || mediaUrl(entry['media:thumbnail']),
    enclosureUrl: atomLink(entry.link, 'enclosure'),
  }, link || textOf(entry.title))
}

/** 解析 RSS 2.0 / RSS 1.0 (RDF) / Atom，输出统一数据模型。 */
export function parseFeedXml(xml: string, sourceUrl: string, now = Date.now()): ParsedFeed {
  const cleaned = xml.replace(/^\uFEFF/, '').trim()
  const source = sourceTypeForUrl(sourceUrl)
  if (!/^(<\?xml|<rss|<feed|<rdf:RDF)/i.test(cleaned)) {
    throw new ProxyError('INVALID_FORMAT', '内容不是有效的 RSS / Atom XML')
  }

  let doc: Obj
  try {
    doc = asObject(parser.parse(cleaned))
  } catch {
    throw new ProxyError('INVALID_FORMAT', 'XML 解析失败')
  }

  const rss2 = asObject(doc.rss)
  const atom = asObject(doc.feed)
  const rdf = asObject(doc['rdf:RDF'])

  if (rss2.channel) {
    const channel = asObject(rss2.channel)
    return {
      feed: {
        title: textOf(channel.title),
        description: textOf(channel.description),
        siteUrl: linkOf(channel.link) || sourceUrl,
      },
      items: toArray(channel.item).slice(0, MAX_ITEMS).map(mapRss2),
      format: 'rss2',
      sourceType: source,
      fetchedAt: now,
    }
  }

  if (rdf.channel || rdf.item) {
    const channel = asObject(rdf.channel)
    return {
      feed: {
        title: textOf(channel.title),
        description: textOf(channel.description),
        siteUrl: linkOf(channel.link) || sourceUrl,
      },
      items: toArray(rdf.item).slice(0, MAX_ITEMS).map(mapRss1),
      format: 'rss1',
      sourceType: source,
      fetchedAt: now,
    }
  }

  if (atom.title || atom.entry) {
    return {
      feed: {
        title: textOf(atom.title),
        description: textOf(atom.subtitle),
        siteUrl: atomLink(atom.link, 'alternate') || atomLink(atom.link) || sourceUrl,
      },
      items: toArray(atom.entry).slice(0, MAX_ITEMS).map((entry) => (
        source === 'youtube' ? mapYouTubeEntry(entry, atom.author) : mapAtom(entry, atom.author)
      )),
      format: 'atom',
      sourceType: source,
      fetchedAt: now,
    }
  }

  throw new ProxyError('INVALID_FORMAT', '无法识别的订阅格式')
}

/** JSON Feed 1.0 / 1.1 → 统一数据模型。 */
export function parseJsonFeed(text: string, sourceUrl: string, now = Date.now()): ParsedFeed {
  let doc: Obj
  try {
    doc = JSON.parse(text)
  } catch {
    throw new ProxyError('INVALID_FORMAT', 'JSON Feed 解析失败')
  }
  const version = textOf(doc.version)
  if (!version.startsWith('https://jsonfeed.org/version/')) {
    throw new ProxyError('INVALID_FORMAT', '不支持的 JSON Feed 版本')
  }

  const home = httpUrl(textOf(doc.home_page_url)) || httpUrl(textOf(doc.url)) || sourceUrl
  const authors = toArray(doc.authors)
  const feedAuthor = textOf(asObject(doc.author).name) || textOf(authors[0]?.name)

  const items = (Array.isArray(doc.items) ? doc.items : []).slice(0, MAX_ITEMS).map((raw, index) => {
    const item = asObject(raw)
    const attachments = toArray(item.attachments)
    const attachmentUrls = attachments.map((a) => httpUrl(textOf(a.url))).filter(Boolean)
    const image = httpUrl(textOf(item.image))
      || attachmentUrls.find((u) => /\.(png|jpe?g|gif|webp|avif)(\?|$)/i.test(u))
      || ''
    const link = httpUrl(textOf(item.url)) || httpUrl(textOf(item.external_url))
    return finishItem({
      title: textOf(item.title),
      link,
      description: textOf(item.summary) || textOf(item.content_text),
      content: textOf(item.content_html) || textOf(item.content_text) || textOf(item.summary),
      author: textOf(asObject(item.author).name) || textOf(item.author?.name) || feedAuthor,
      publishedAt: parseDateValue(textOf(item.date_published) || textOf(item.date_modified)),
      guid: textOf(item.id) || link,
      imageUrl: image,
      enclosureUrl: attachmentUrls[0] || '',
    }, link || `json-${index}`)
  })

  return {
    feed: {
      title: textOf(doc.title),
      description: textOf(doc.description),
      siteUrl: home,
    },
    items,
    format: 'json',
    sourceType: 'json',
    fetchedAt: now,
  }
}

/** 统一入口：按内容自动识别 JSON Feed 或 XML 订阅。 */
export function parseSource(text: string, sourceUrl: string, now = Date.now()): ParsedFeed {
  const cleaned = text.replace(/^\uFEFF/, '').trim()
  if (cleaned.startsWith('{')) return parseJsonFeed(cleaned, sourceUrl, now)
  return parseFeedXml(cleaned, sourceUrl, now)
}
