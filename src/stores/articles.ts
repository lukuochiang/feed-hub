import { defineStore } from 'pinia'
import { ref } from 'vue'
import { db } from '@/database/db'
import { useSettingsStore } from './settings'
import { articleId } from '@/utils/id'
import { htmlToText, sanitizeHtml } from '@/utils/sanitize'
import { safeExternalUrl } from '@/utils/url'
import { sortValue } from '@/utils/date'
import type { Article, Feed, NormalizedArticle } from '@/types'

const MAX_CONTENT_LENGTH = 200_000
const MAX_DESCRIPTION_LENGTH = 20_000

function clamp(value: string, max: number): string {
  return value.length > max ? value.slice(0, max) : value
}

export const useArticleStore = defineStore('articles', () => {
  const articles = ref<Article[]>([])
  const loading = ref(false)

  async function load(): Promise<void> {
    loading.value = true
    try {
      articles.value = await db.articles.toArray()
    } finally {
      loading.value = false
    }
  }

  async function ingest(feed: Feed, items: NormalizedArticle[], fetchedAt = Date.now()): Promise<{ added: number; updated: number }> {
    const unique = new Map<string, NormalizedArticle>()
    for (const item of items) {
      const guid = String(item.guid || item.link || item.title || '').trim()
      if (!guid) continue
      unique.set(guid, item)
    }

    const rows: Article[] = Array.from(unique, ([guid, item]) => ({
      id: articleId(feed.id, guid),
      feedId: feed.id,
      guid,
      title: htmlToText(item.title, 500) || '（无标题）',
      link: safeExternalUrl(item.link) || '',
      description: sanitizeHtml(clamp(item.description || '', MAX_DESCRIPTION_LENGTH)),
      content: sanitizeHtml(clamp(item.content || item.description || '', MAX_CONTENT_LENGTH)),
      author: htmlToText(item.author, 120),
      publishedAt: item.publishedAt ?? null,
      fetchedAt,
      isRead: false,
      isStarred: false,
      lastReadAt: null,
      imageUrl: safeExternalUrl(item.imageUrl) || '',
      enclosureUrl: safeExternalUrl(item.enclosureUrl) || '',
      sourceType: feed.sourceType || 'rss',
    }))

    const existing = new Map(
      (await db.articles.bulkGet(rows.map((r) => r.id)))
        .filter((row): row is Article => !!row)
        .map((row) => [row.id, row]),
    )

    let added = 0
    let updated = 0
    rows.forEach((row) => {
      const old = existing.get(row.id)
      if (!old) added += 1
      else updated += 1
      row.isRead = old?.isRead ?? false
      row.isStarred = old?.isStarred ?? false
      row.lastReadAt = old?.lastReadAt ?? null
    })

    if (rows.length) await db.articles.bulkPut(rows)
    await load()
    await prune()
    return { added, updated }
  }

  /** 缓存数量限制：超出后删除最旧的非收藏文章，收藏文章始终保留。 */
  async function prune(limitOverride?: number): Promise<number> {
    const limit = limitOverride ?? useSettingsStore().settings.cacheLimit
    if (limit < 0 || articles.value.length <= limit) return 0

    const ranked = [...articles.value].sort((a, b) => sortValue(b.publishedAt, b.fetchedAt) - sortValue(a.publishedAt, a.fetchedAt))
    const keep = new Set(ranked.slice(0, limit).map((a) => a.id))
    for (const article of articles.value) {
      if (article.isStarred) keep.add(article.id)
    }
    const toDelete = articles.value.filter((a) => !keep.has(a.id)).map((a) => a.id)
    if (toDelete.length) {
      await db.articles.bulkDelete(toDelete)
      await load()
    }
    return toDelete.length
  }

  async function markRead(ids: string[], read: boolean): Promise<void> {
    if (!ids.length) return
    await db.articles.where('id').anyOf(ids).modify({ isRead: read, lastReadAt: read ? Date.now() : null })
    await load()
  }

  async function toggleStar(id: string): Promise<void> {
    const article = articles.value.find((a) => a.id === id)
    if (!article) return
    await db.articles.update(id, { isStarred: !article.isStarred })
    article.isStarred = !article.isStarred
  }

  async function removeByFeeds(feedIds: string[]): Promise<void> {
    if (!feedIds.length) return
    await db.articles.where('feedId').anyOf(feedIds).delete()
    await load()
  }

  async function removeByFeed(feedId: string): Promise<void> {
    await removeByFeeds([feedId])
  }

  async function clearAll(): Promise<void> {
    await db.articles.clear()
    articles.value = []
  }

  return { articles, loading, load, ingest, prune, markRead, toggleStar, removeByFeeds, removeByFeed, clearAll }
})
