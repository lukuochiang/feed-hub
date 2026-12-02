import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { db } from '@/database/db'
import { useFeedStore } from '@/stores/feeds'
import { useArticleStore } from '@/stores/articles'
import { useCategoryStore } from '@/stores/categories'
import { selectArticles, unreadCount } from '@/utils/articles'
import type { FetchFeedResult, NormalizedArticle } from '@/types'

const item = (guid: string, title: string): NormalizedArticle => ({
  guid, title, link: `https://example.com/${guid}`, description: '<p>摘要</p>',
  content: '<p>正文</p>', author: '作者', publishedAt: Date.parse('2026-12-01T10:00:00Z'),
  imageUrl: '', enclosureUrl: '',
})

function feedResponse(items: NormalizedArticle[]): FetchFeedResult {
  return {
    feed: { title: '测试订阅', description: '描述', siteUrl: 'https://example.com' },
    items, format: 'rss2', sourceType: 'rss', fetchedAt: Date.now(),
  }
}

function stubWorker(payload: FetchFeedResult): void {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(payload), {
    status: 200, headers: { 'content-type': 'application/json' },
  })))
}

describe('订阅与文章管理', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    await db.delete()
    await db.open()
    vi.unstubAllGlobals()
  })

  it('添加订阅会抓取、去重保存文章；重复刷新不产生重复', async () => {
    stubWorker(feedResponse([item('a', '文章 A'), item('b', '文章 B')]))
    const feedStore = useFeedStore()
    await feedStore.load()
    const feed = await feedStore.add('https://example.com/feed')
    const articles = useArticleStore()
    await articles.load()

    expect(feed.title).toBe('测试订阅')
    expect(articles.articles).toHaveLength(2)
    expect(await db.articles.count()).toBe(2)

    await feedStore.refresh(feed.id)
    expect(articles.articles).toHaveLength(2)
  })

  it('刷新保留已读与收藏状态，并支持筛选和批量已读', async () => {
    stubWorker(feedResponse([item('a', '文章 A'), item('b', '文章 B')]))
    const feedStore = useFeedStore()
    await feedStore.load()
    const feed = await feedStore.add('example.com/feed')
    const articles = useArticleStore()
    await articles.load()

    const first = articles.articles.find((a) => a.guid === 'a')!
    await articles.markRead([first.id], true)
    await articles.toggleStar(first.id)
    await feedStore.refresh(feed.id)

    const refreshed = articles.articles.find((a) => a.guid === 'a')!
    expect(refreshed.isRead).toBe(true)
    expect(refreshed.isStarred).toBe(true)
    expect(refreshed.lastReadAt).toBeGreaterThan(0)
    expect(unreadCount(articles.articles)).toBe(1)
    expect(selectArticles(articles.articles, { view: 'unread' })).toHaveLength(1)
    expect(selectArticles(articles.articles, { view: 'starred' })).toHaveLength(1)
    expect(selectArticles(articles.articles, { view: 'recent' })).toHaveLength(1)

    await articles.markRead(articles.articles.map((a) => a.id), true)
    expect(selectArticles(articles.articles, { view: 'unread' })).toHaveLength(0)
  })

  it('重复地址被拒绝；删除订阅同时删除其文章', async () => {
    stubWorker(feedResponse([item('a', '文章 A')]))
    const feedStore = useFeedStore()
    await feedStore.load()
    await feedStore.add('https://example.com/feed')
    await expect(feedStore.add('https://example.com/feed')).rejects.toThrow(/已添加/)

    const articles = useArticleStore()
    await articles.load()
    await feedStore.remove(feedStore.feeds[0].id)
    expect(feedStore.feeds).toHaveLength(0)
    expect(articles.articles).toHaveLength(0)
  })

  it('缓存上限生效且收藏文章保留', async () => {
    stubWorker(feedResponse([item('a', '文章 A'), item('b', '文章 B')]))
    const feedStore = useFeedStore()
    const categoryStore = useCategoryStore()
    await categoryStore.load()
    await feedStore.load()
    await feedStore.add('https://example.com/feed')
    const articles = useArticleStore()
    await articles.load()
    const starred = articles.articles.find((a) => a.guid === 'a')!
    await articles.toggleStar(starred.id)

    const removed = await articles.prune(0)
    expect(removed).toBe(1)
    expect(articles.articles).toHaveLength(1)
    expect(articles.articles[0].id).toBe(starred.id)
  })

  it('按分类筛选文章', async () => {
    stubWorker(feedResponse([item('a', '文章 A')]))
    const feedStore = useFeedStore()
    const categoryStore = useCategoryStore()
    await categoryStore.load()
    await feedStore.load()
    const feed = await feedStore.add('https://example.com/feed', { categoryId: 'dev' })
    const articles = useArticleStore()
    await articles.load()
    expect(selectArticles(articles.articles, { view: 'all', categoryId: 'dev', feeds: feedStore.feeds })).toHaveLength(1)
    expect(selectArticles(articles.articles, { view: 'all', categoryId: 'news', feeds: feedStore.feeds })).toHaveLength(0)
    expect(feed.categoryId).toBe('dev')
  })
})
