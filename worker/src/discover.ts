import { assertSafeUrl, ProxyError, readLimitedText, fetchWithPolicy, type SecurityPolicy } from './security'

export interface FeedCandidate {
  url: string
  title: string
  type: string
}

export interface DiscoverResult {
  siteUrl: string
  candidates: FeedCandidate[]
}

const FEED_TYPES = /application\/(rss|atom|feed)\+xml|application\/(rss|feed)\+json|text\/xml|application\/xml|application\/json/i
const FEED_PATH = /(feed|rss|atom|\.xml)(\/|$|\?)/i
const MAX_CANDIDATES = 12

function attributesOf(tag: string): Record<string, string> {
  const result: Record<string, string> = {}
  const pattern = /([:\w-]+)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/g
  for (const match of tag.matchAll(pattern)) {
    result[match[1].toLowerCase()] = match[3] ?? match[4] ?? match[5] ?? ''
  }
  return result
}

function plainText(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80)
}

/** 从网站 HTML 中自动发现 RSS / Atom / JSON Feed 地址。所有结果都经过 SSRF 校验。 */
export async function discoverFeeds(rawUrl: string, policy: Partial<SecurityPolicy> = {}): Promise<DiscoverResult> {
  const { response, finalUrl } = await fetchWithPolicy(rawUrl, policy)
  if (!response.ok) throw new ProxyError('UPSTREAM_ERROR', `目标站点返回 HTTP ${response.status}`, 502)

  const html = await readLimitedText(response, policy.maxBytes ?? 2 * 1024 * 1024)
  const candidates: FeedCandidate[] = []
  const seen = new Set<string>()

  const add = (href: string, title: string, type: string): void => {
    if (!href || candidates.length >= MAX_CANDIDATES) return
    let resolved: string
    try {
      resolved = assertSafeUrl(new URL(href, finalUrl).toString()).toString()
    } catch {
      return
    }
    if (seen.has(resolved)) return
    seen.add(resolved)
    candidates.push({ url: resolved, title: title || new URL(resolved).hostname, type: type || 'application/rss+xml' })
  }

  for (const match of html.matchAll(/<link\b[^>]*>/gi)) {
    const attrs = attributesOf(match[0])
    const rel = (attrs.rel || '').toLowerCase()
    const type = (attrs.type || '').toLowerCase()
    const href = attrs.href || ''
    if ((rel.includes('alternate') || rel === 'feed') && (FEED_TYPES.test(type) || FEED_PATH.test(href))) {
      add(href, attrs.title || '', type)
    }
  }

  if (!candidates.length) {
    for (const match of html.matchAll(/<a\b[^>]*href\s*=\s*["'][^"']+["'][^>]*>([\s\S]{0,200}?)<\/a>/gi)) {
      const attrs = attributesOf(match[0])
      const href = attrs.href || ''
      if (FEED_PATH.test(href)) add(href, plainText(match[1]), '')
    }
  }

  if (!candidates.length) throw new ProxyError('NO_FEEDS_FOUND', '未在该网站发现可用的订阅地址', 404)
  return { siteUrl: finalUrl, candidates }
}
