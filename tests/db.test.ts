import { beforeEach, describe, expect, it } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import Dexie from 'dexie'
import { createDatabase, db } from '@/database/db'
import { DEFAULT_CATEGORIES, DEFAULT_SETTINGS } from '@/database/defaults'
import { useSettingsStore } from '@/stores/settings'
import { useCategoryStore } from '@/stores/categories'

describe('IndexedDB 本地持久化', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    await db.delete()
    await db.open()
  })

  it('新库自动写入默认分类与设置，刷新后仍存在', async () => {
    expect(await db.categories.count()).toBe(DEFAULT_CATEGORIES.length)
    expect(await db.settings.get('default')).toMatchObject(DEFAULT_SETTINGS)

    const reopened = createDatabase('feed-hub')
    expect(await reopened.categories.count()).toBe(DEFAULT_CATEGORIES.length)
    expect(await reopened.settings.get('default')).toMatchObject({ theme: 'light' })
    reopened.close()
  })

  it('设置更新落库并可再次读取', async () => {
    const store = useSettingsStore()
    await store.initialize()
    await store.update({ theme: 'dark', cacheLimit: 120 })
    expect((await db.settings.get('default'))?.theme).toBe('dark')

    setActivePinia(createPinia())
    const second = useSettingsStore()
    await second.initialize()
    expect(second.settings.cacheLimit).toBe(120)
    expect(document.documentElement.classList.contains('dark')).toBe(true)
    await second.update({ theme: 'light' })
  })

  it('分类重命名与删除会把订阅置为未分类', async () => {
    const store = useCategoryStore()
    await store.load()
    await store.rename('dev', '研发')
    expect((await db.categories.get('dev'))?.name).toBe('研发')

    const now = Date.now()
    await db.feeds.add({
      id: 'f1', title: '测试', url: 'https://example.com/feed', description: '', siteUrl: 'https://example.com',
      categoryId: 'dev', sortOrder: 1, lastFetchedAt: now, createdAt: now, updatedAt: now, lastError: null, sourceType: 'rss',
    })
    await store.remove('dev')
    expect((await db.feeds.get('f1'))?.categoryId).toBeNull()
    expect(await db.categories.get('dev')).toBeUndefined()
  })

  it('升级到 v2 时为旧文章补齐 lastReadAt', async () => {
    const legacy = new Dexie('feed-hub-legacy')
    legacy.version(1).stores({
      feeds: 'id, url, categoryId, createdAt, lastFetchedAt',
      articles: 'id, feedId, guid, publishedAt, fetchedAt, isRead, isStarred, [feedId+isRead]',
      categories: 'id, name, sortOrder',
      settings: 'id',
    })
    await legacy.table('articles').add({
      id: 'old-1', feedId: 'f', guid: 'g', title: '旧文章', link: '', description: '', content: '',
      author: '', publishedAt: null, fetchedAt: 1, isRead: false, isStarred: false,
    })
    legacy.close()

    const upgraded = createDatabase('feed-hub-legacy')
    await upgraded.open()
    expect((await upgraded.articles.get('old-1'))?.lastReadAt).toBeNull()
    upgraded.close()
    await createDatabase('feed-hub-legacy').delete()
  })

  it('升级到 v3 时补齐来源类型并创建 AI 缓存表', async () => {
    const legacy = new Dexie('feed-hub-v3-legacy')
    legacy.version(1).stores({
      feeds: 'id, url, categoryId, createdAt, lastFetchedAt',
      articles: 'id, feedId, guid, publishedAt, fetchedAt, isRead, isStarred',
      categories: 'id, name, sortOrder',
      settings: 'id',
    })
    legacy.version(2).stores({
      feeds: 'id, url, categoryId, createdAt, lastFetchedAt',
      articles: 'id, feedId, guid, publishedAt, fetchedAt, isRead, isStarred, lastReadAt',
      categories: 'id, name, sortOrder',
      settings: 'id',
    })
    await legacy.table('feeds').add({
      id: 'f', title: '旧源', url: 'https://example.com/feed', description: '', siteUrl: '',
      categoryId: null, icon: '', lastFetchedAt: 1, createdAt: 1, updatedAt: 1, lastError: null,
    })
    await legacy.table('articles').add({
      id: 'a', feedId: 'f', guid: 'g', title: '文章', link: '', description: '', content: '',
      author: '', publishedAt: null, fetchedAt: 1, isRead: false, isStarred: false, lastReadAt: null,
      imageUrl: '', enclosureUrl: '',
    })
    await legacy.table('settings').add({
      id: 'default', theme: 'dark', defaultView: 'all', refreshInterval: 0,
      articleSortOrder: 'newest', cacheLimit: 100,
    })
    legacy.close()

    const upgraded = createDatabase('feed-hub-v3-legacy')
    await upgraded.open()
    expect((await upgraded.feeds.get('f'))?.sourceType).toBe('rss')
    expect((await upgraded.articles.get('a'))?.sourceType).toBe('rss')
    expect(await upgraded.aiCache.count()).toBe(0)
    expect((await upgraded.settings.get('default'))?.theme).toBe('dark')

    const migratedFeed = await upgraded.feeds.get('f')
    expect(migratedFeed?.sortOrder).toBe(1)
    expect(migratedFeed && 'icon' in migratedFeed).toBe(false)
    expect((await upgraded.settings.get('default'))?.feedSortOrder).toBe('manual')
    upgraded.close()
    await createDatabase('feed-hub-v3-legacy').delete()
  })

  it('旧设置缺少新字段时用默认值补齐', async () => {
    await db.settings.put({ id: 'default', theme: 'dark', cacheLimit: 120 } as never)
    setActivePinia(createPinia())
    const store = useSettingsStore()
    await store.initialize()
    expect(store.settings.aiEnabled).toBe(false)
    expect(store.settings.aiModel).toBe('gpt-4o-mini')
    expect(store.settings.searchHistory).toEqual([])
    expect(store.settings.feedSortOrder).toBe('manual')
    expect(store.settings.cacheLimit).toBe(120)
  })
})
