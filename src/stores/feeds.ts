import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { db } from '@/database/db'
import { createId } from '@/utils/id'
import { htmlToText } from '@/utils/sanitize'
import { hostnameOf, normalizeFeedUrl, safeExternalUrl } from '@/utils/url'
import { fetchFeed, FeedFetchError } from '@/services/rssProxy'
import { useArticleStore } from './articles'
import { useCategoryStore } from './categories'
import type { Feed, OpmlFeed } from '@/types'

interface AddOptions {
  title?: string
  categoryId?: string | null
}

export interface RefreshProgress {
  done: number
  total: number
  failed: number
  title: string
  ok: boolean
}

export const useFeedStore = defineStore('feeds', () => {
  const feeds = ref<Feed[]>([])
  const loading = ref(false)
  const refreshing = ref(false)

  const byId = computed(() => new Map(feeds.value.map((f) => [f.id, f])))

  async function load(): Promise<void> {
    loading.value = true
    try {
      feeds.value = await db.feeds.orderBy('sortOrder').toArray()
    } finally {
      loading.value = false
    }
  }

  async function add(inputUrl: string, options: AddOptions = {}): Promise<Feed> {
    const url = normalizeFeedUrl(inputUrl)
    if (!url) throw new FeedFetchError('INVALID_URL')
    if (feeds.value.some((f) => f.url === url)) {
      throw new FeedFetchError('DUPLICATE', '该订阅源已添加')
    }

    const result = await fetchFeed(url)
    const siteUrl = safeExternalUrl(result.feed.siteUrl) || safeExternalUrl(url) || url
    const now = Date.now()
    const feed: Feed = {
      id: createId(),
      title: (options.title || '').trim() || htmlToText(result.feed.title, 120) || hostnameOf(url),
      url,
      description: htmlToText(result.feed.description, 500),
      siteUrl,
      categoryId: options.categoryId ?? null,
      sortOrder: feeds.value.length + 1,
      lastFetchedAt: result.fetchedAt || now,
      createdAt: now,
      updatedAt: now,
      lastError: null,
      sourceType: result.sourceType || 'rss',
    }

    await db.feeds.add(feed)
    await useArticleStore().ingest(feed, result.items, result.fetchedAt || now)
    feeds.value.push(feed)
    return feed
  }

  async function refresh(id: string): Promise<void> {
    const feed = byId.value.get(id)
    if (!feed) throw new Error('订阅源不存在')
    try {
      const result = await fetchFeed(feed.url)
      const siteUrl = safeExternalUrl(result.feed.siteUrl) || feed.siteUrl
      const patch: Partial<Feed> = {
        description: htmlToText(result.feed.description, 500) || feed.description,
        siteUrl,
        lastFetchedAt: result.fetchedAt || Date.now(),
        updatedAt: Date.now(),
        lastError: null,
        sourceType: result.sourceType || feed.sourceType || 'rss',
      }
      await db.feeds.update(id, patch)
      Object.assign(feed, patch)
      await useArticleStore().ingest(feed, result.items, result.fetchedAt || Date.now())
    } catch (error) {
      const message = error instanceof Error ? error.message : '未知错误'
      await db.feeds.update(id, { lastError: message })
      feed.lastError = message
      throw error
    }
  }

  async function refreshAll(options: {
    concurrency?: number
    onProgress?: (progress: RefreshProgress) => void
  } = {}): Promise<{ success: number; failed: number }> {
    if (refreshing.value) return { success: 0, failed: 0 }
    const list = [...feeds.value]
    if (!list.length) return { success: 0, failed: 0 }

    refreshing.value = true
    let success = 0
    let failed = 0
    let cursor = 0
    const total = list.length
    const workers = Math.max(1, Math.min(8, options.concurrency ?? 3))
    try {
      await Promise.all(Array.from({ length: Math.min(workers, total) }, async () => {
        while (cursor < total) {
          const feed = list[cursor]
          cursor += 1
          let ok = false
          try {
            await refresh(feed.id)
            success += 1
            ok = true
          } catch {
            failed += 1
          }
          options.onProgress?.({ done: success + failed, total, failed, title: feed.title, ok })
        }
      }))
    } finally {
      refreshing.value = false
    }
    return { success, failed }
  }

  async function update(id: string, patch: Partial<Pick<Feed, 'title' | 'categoryId' | 'url' | 'siteUrl'>>): Promise<void> {
    const clean = { ...patch, title: patch.title?.trim(), updatedAt: Date.now() }
    await db.feeds.update(id, clean)
    const feed = byId.value.get(id)
    if (feed) Object.assign(feed, clean)
  }

  /** 更换订阅地址：先验证新地址可用，成功后保留原有文章与阅读状态。 */
  async function changeUrl(id: string, inputUrl: string): Promise<void> {
    const feed = byId.value.get(id)
    if (!feed) throw new Error('订阅源不存在')
    let url = ''
    try {
      url = normalizeFeedUrl(inputUrl)
    } catch {
      throw new FeedFetchError('INVALID_URL')
    }
    if (!url) throw new FeedFetchError('INVALID_URL')
    if (feeds.value.some((f) => f.url === url && f.id !== id)) {
      throw new FeedFetchError('DUPLICATE', '该地址已被其他订阅使用')
    }

    const result = await fetchFeed(url)
    const patch: Partial<Feed> = {
      url,
      siteUrl: safeExternalUrl(result.feed.siteUrl) || safeExternalUrl(url) || feed.siteUrl,
      sourceType: result.sourceType || feed.sourceType,
      lastError: null,
      updatedAt: Date.now(),
    }
    await db.feeds.update(id, patch)
    Object.assign(feed, patch)
    await useArticleStore().ingest(feed, result.items, result.fetchedAt || Date.now())
  }

  /** 在手动排序模式下移动订阅位置，delta 为 -1 上移 / +1 下移。 */
  async function move(id: string, delta: number): Promise<void> {
    const ids = [...feeds.value].sort((a, b) => a.sortOrder - b.sortOrder).map((f) => f.id)
    const from = ids.indexOf(id)
    const to = from + delta
    if (from < 0 || to < 0 || to >= ids.length) return
    ids.splice(to, 0, ids.splice(from, 1)[0])
    await Promise.all(ids.map((feedId, index) => db.feeds.update(feedId, { sortOrder: index + 1 })))
    feeds.value.forEach((feed) => { feed.sortOrder = ids.indexOf(feed.id) + 1 })
  }

  async function batchSetCategory(ids: string[], categoryId: string | null): Promise<void> {
    const targets = ids.filter((id) => byId.value.has(id))
    if (!targets.length) return
    await Promise.all(targets.map((id) => db.feeds.update(id, { categoryId, updatedAt: Date.now() })))
    targets.forEach((id) => {
      const feed = byId.value.get(id)
      if (feed) { feed.categoryId = categoryId; feed.updatedAt = Date.now() }
    })
  }

  async function batchRemove(ids: string[]): Promise<void> {
    const targets = [...new Set(ids)].filter((id) => byId.value.has(id))
    if (!targets.length) return
    await db.feeds.bulkDelete(targets)
    await useArticleStore().removeByFeeds(targets)
    feeds.value = feeds.value.filter((f) => !targets.includes(f.id))
  }

  async function remove(id: string): Promise<void> {
    await batchRemove([id])
  }

  async function importFromOpml(items: OpmlFeed[]): Promise<{ added: number; skipped: number; failed: string[] }> {
    const categoryStore = useCategoryStore()
    let added = 0
    let skipped = 0
    const failed: string[] = []

    for (const item of items) {
      let categoryId: string | null = null
      if (item.category) {
        const existing = categoryStore.categories.find((c) => c.name === item.category)
        if (existing) categoryId = existing.id
        else {
          try {
            categoryId = (await categoryStore.add(item.category)).id
          } catch {
            categoryId = null
          }
        }
      }
      try {
        await add(item.xmlUrl, { title: item.title, categoryId })
        added += 1
      } catch (error) {
        if (error instanceof FeedFetchError && error.code === 'DUPLICATE') skipped += 1
        else failed.push(`${item.title}: ${error instanceof Error ? error.message : '导入失败'}`)
      }
    }

    return { added, skipped, failed }
  }

  function unreadCount(feedId?: string): number {
    const { articles } = useArticleStore()
    return articles.reduce((sum, a) => sum + (!a.isRead && (!feedId || a.feedId === feedId) ? 1 : 0), 0)
  }

  return {
    feeds, loading, refreshing, byId,
    load, add, refresh, refreshAll, update, changeUrl, move, batchSetCategory, batchRemove,
    remove, importFromOpml, unreadCount,
  }
})
