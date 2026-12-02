import Dexie, { type EntityTable } from 'dexie'
import type { AiCacheEntry, Article, Category, Feed, Settings } from '@/types'
import { DEFAULT_CATEGORIES, DEFAULT_SETTINGS } from './defaults'

export class FeedHubDatabase extends Dexie {
  feeds!: EntityTable<Feed, 'id'>
  articles!: EntityTable<Article, 'id'>
  categories!: EntityTable<Category, 'id'>
  settings!: EntityTable<Settings, 'id'>
  aiCache!: EntityTable<AiCacheEntry, 'id'>

  constructor(name = 'feed-hub') {
    super(name)

    this.version(1).stores({
      feeds: 'id, url, categoryId, createdAt, lastFetchedAt',
      articles: 'id, feedId, guid, publishedAt, fetchedAt, isRead, isStarred, [feedId+isRead]',
      categories: 'id, name, sortOrder',
      settings: 'id',
    })

    // v2：新增最近阅读时间索引，支持「最近阅读」视图；升级时补齐旧数据。
    this.version(2).stores({
      feeds: 'id, url, categoryId, createdAt, lastFetchedAt',
      articles: 'id, feedId, guid, publishedAt, fetchedAt, isRead, isStarred, lastReadAt, [feedId+isRead]',
      categories: 'id, name, sortOrder',
      settings: 'id',
    }).upgrade((tx) => tx.table('articles').toCollection().modify({ lastReadAt: null }))

    // v3：统一来源类型（JSON Feed / GitHub / YouTube）与 AI 结果缓存。
    this.version(3).stores({
      feeds: 'id, url, categoryId, createdAt, lastFetchedAt, sourceType',
      articles: 'id, feedId, guid, publishedAt, fetchedAt, isRead, isStarred, lastReadAt, sourceType, [feedId+isRead]',
      categories: 'id, name, sortOrder',
      settings: 'id',
      aiCache: 'id, articleId, kind, createdAt',
    }).upgrade((tx) => Promise.all([
      tx.table('feeds').toCollection().modify({ sourceType: 'rss' }),
      tx.table('articles').toCollection().modify({ sourceType: 'rss' }),
    ]))

    // v4：订阅手动排序、订阅列表排序设置；移除未使用的外部 favicon 地址（隐私优先）。
    this.version(4).stores({
      feeds: 'id, url, categoryId, createdAt, lastFetchedAt, sourceType, sortOrder, [categoryId+sortOrder]',
      articles: 'id, feedId, guid, publishedAt, fetchedAt, isRead, isStarred, lastReadAt, sourceType, [feedId+isRead]',
      categories: 'id, name, sortOrder',
      settings: 'id',
      aiCache: 'id, articleId, kind, createdAt',
    }).upgrade(async (tx) => {
      const ordered = await tx.table('feeds').orderBy('createdAt').toArray()
      const positions = new Map(ordered.map((feed, index) => [feed.id as string, index + 1]))
      await tx.table('feeds').toCollection().modify((feed: Record<string, unknown>) => {
        feed.sortOrder = positions.get(feed.id as string) ?? 1
        delete feed.icon
      })
      await tx.table('settings').toCollection().modify((settings: Record<string, unknown>) => {
        settings.feedSortOrder = settings.feedSortOrder || 'manual'
      })
    })

    this.on('populate', async () => {
      await this.categories.bulkAdd(DEFAULT_CATEGORIES.map((c) => ({ ...c, createdAt: Date.now() })))
      await this.settings.add({ ...DEFAULT_SETTINGS })
    })
  }
}

/** 测试中可使用 new FeedHubDatabase('test-name') 隔离数据。 */
export function createDatabase(name?: string): FeedHubDatabase {
  return new FeedHubDatabase(name)
}

export const db = createDatabase()
