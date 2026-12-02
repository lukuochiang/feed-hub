import type { Article, Feed } from '@/types'

/** 轻量纯文本化，避免全文检索时反复构造 DOM。 */
export function plainText(html: string): string {
  return html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim().toLowerCase()
}

/** 支持引号短语与空格分隔的多关键词（AND）。 */
export function parseQuery(raw: string): string[] {
  const matches = raw.match(/"[^"]+"|\S+/g) || []
  return matches
    .map((token) => (token.startsWith('"') && token.endsWith('"') ? token.slice(1, -1) : token))
    .map((token) => token.trim().toLowerCase())
    .filter(Boolean)
}

/**
 * 本地全文检索：标题权重最高，其次摘要、正文与来源/作者。
 * 数据全部来自 IndexedDB，不向服务器发送搜索词。
 */
export function searchArticles(articles: Article[], feeds: Feed[], query: string): Article[] {
  const terms = parseQuery(query)
  if (!terms.length) return articles

  const feedMap = new Map(feeds.map((f) => [f.id, f]))
  const scored: { article: Article; score: number }[] = []

  for (const article of articles) {
    const title = plainText(article.title)
    const summary = plainText(article.description)
    const content = plainText(article.content)
    const meta = plainText(`${article.author} ${feedMap.get(article.feedId)?.title || ''}`)
    let score = 0
    let matched = true

    for (const term of terms) {
      const inTitle = title.includes(term)
      const inSummary = summary.includes(term)
      const inContent = content.includes(term)
      const inMeta = meta.includes(term)
      if (!inTitle && !inSummary && !inContent && !inMeta) {
        matched = false
        break
      }
      score += (inTitle ? 5 : 0) + (inSummary ? 2 : 0) + (inContent ? 1 : 0) + (inMeta ? 1 : 0)
    }

    if (matched) scored.push({ article, score })
  }

  return scored.sort((a, b) => b.score - a.score).map((entry) => entry.article)
}
