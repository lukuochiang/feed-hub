import type { Article, Feed, ViewMode } from '@/types'
import { sortValue } from './date'
import { plainText } from './search'

export interface ArticleFilter {
  view: ViewMode
  feedId?: string | null
  categoryId?: string | null
  sortOrder?: 'newest' | 'oldest'
  feeds?: Feed[]
  excludeKeywords?: string[]
}

/** 统一的筛选与排序入口，列表视图与测试共用。 */
export function selectArticles(articles: Article[], filter: ArticleFilter): Article[] {
  const { view, feedId, categoryId, sortOrder = 'newest' } = filter
  const feedMap = new Map((filter.feeds || []).map((f) => [f.id, f]))
  const excluded = (filter.excludeKeywords || []).map((k) => k.trim().toLowerCase()).filter(Boolean)

  let result = articles.filter((a) => {
    if (excluded.length) {
      const text = plainText(`${a.title} ${a.description}`)
      if (excluded.some((keyword) => text.includes(keyword))) return false
    }
    if (view === 'unread' && a.isRead) return false
    if (view === 'read' && !a.isRead) return false
    if (view === 'starred' && !a.isStarred) return false
    if (view === 'recent' && !a.lastReadAt) return false
    if (feedId && a.feedId !== feedId) return false
    if (categoryId) {
      const feed = feedMap.get(a.feedId)
      if (!feed || feed.categoryId !== categoryId) return false
    }
    return true
  })

  const direction = sortOrder === 'newest' ? -1 : 1
  result = [...result].sort((a, b) => {
    if (view === 'recent') {
      const delta = (a.lastReadAt || 0) - (b.lastReadAt || 0)
      if (delta !== 0) return -delta
    }
    const delta = sortValue(a.publishedAt, a.fetchedAt) - sortValue(b.publishedAt, b.fetchedAt)
    return delta === 0 ? b.id.localeCompare(a.id) : delta * direction
  })

  return result
}

export function unreadCount(articles: Article[], feedId?: string): number {
  return articles.reduce((sum, a) => sum + (!a.isRead && (!feedId || a.feedId === feedId) ? 1 : 0), 0)
}
