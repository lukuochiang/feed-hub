import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { db } from '@/database/db'
import { useFeedStore } from '@/stores/feeds'
import { useArticleStore } from '@/stores/articles'
import { useCategoryStore } from '@/stores/categories'
import type { Article, Feed, FetchFeedResult, NormalizedArticle } from '@/types'

function makeFeed(id: string, title: string, url: string, sortOrder: number, categoryId: string | null = null): Feed {
  const now = Date.now()
  return {
    id, title, url, description: '', siteUrl: 'https://example.com', categoryId, sortOrder,
    lastFetchedAt: now, createdAt: now, updatedAt: now, lastError: null, sourceType: 'rss',
  }
}

function response(items: NormalizedArticle[] = []): FetchFeedResult {
  return {
    feed: { title: '新源', description: '', siteUrl: 'https://example.com' },
    items, format: 'rss2', sourceType: 'rss', fetchedAt: Date.now(),
  }
}

function stubFetch(payload: FetchFeedResult, delayMs = 0): ReturnType<typeof vi.fn> {
  const impl = vi.fn(async () => {
    if (delayMs) await new Promise((resolve) => setTimeout(resolve, delayMs))
    return new Response(JSON.stringify(payload), { status: 200 })
  })
  vi.stubGlobal('fetch', impl)
  return impl
}

const item: NormalizedArticle = {
  guid: 'g', title: '文章', link: 'https://example.com/a', description: '<p>摘要</p>',
  content: '<p>正文</p>', author: '', publishedAt: 100, imageUrl: '', enclosureUrl: '',
}

describe('订阅管理增强', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    await db.delete()
    await db.open()
    vi.unstubAllGlobals()
  })

  it('修改订阅 URL 时验证新地址并保留已读/收藏文章', async () => {
    await db.feeds.add(makeFeed('f1', '旧源', 'https://old.example/feed', 1))
    const feedStore = useFeedStore()
    await feedStore.load()
    const articles = useArticleStore()
    await articles.load()
    await db.articles.add({
      id: 'f1::g', feedId: 'f1', guid: 'g', title: '文章', link: '', description: '', content: '',
      author: '', publishedAt: 100, fetchedAt: 100, isRead: true, isStarred: true, lastReadAt: 200,
      imageUrl: '', enclosureUrl: '', sourceType: 'rss',
    } as Article)
    await articles.load()

    stubFetch(response([item]))
    await feedStore.changeUrl('f1', 'old2.example/new')
    expect(feedStore.feeds[0].url).toBe('https://old2.example/new')
    expect((await db.feeds.get('f1'))?.url).toBe('https://old2.example/new')
    await articles.load()
    expect(articles.articles).toHaveLength(1)
    expect(articles.articles[0]).toMatchObject({ isRead: true, isStarred: true, lastReadAt: 200 })

    await db.feeds.add(makeFeed('f2', '其他源', 'https://taken.example/feed', 2))
    await feedStore.load()
    await expect(feedStore.changeUrl('f1', 'https://taken.example/feed')).rejects.toMatchObject({ code: 'DUPLICATE' })
    await expect(feedStore.changeUrl('f1', 'ftp://example.com')).rejects.toMatchObject({ code: 'INVALID_URL' })
    expect(feedStore.byId.get('f1')?.url).toBe('https://old2.example/new')
  })

  it('手动排序可上移/下移并落库', async () => {
    await db.feeds.bulkAdd([
      makeFeed('a', 'A', 'https://a.example/feed', 1),
      makeFeed('b', 'B', 'https://b.example/feed', 2),
      makeFeed('c', 'C', 'https://c.example/feed', 3),
    ])
    const store = useFeedStore()
    await store.load()
    await store.move('a', 1)
    expect([...store.feeds].sort((x, y) => x.sortOrder - y.sortOrder).map((f) => f.id)).toEqual(['b', 'a', 'c'])
    expect((await db.feeds.get('a'))?.sortOrder).toBe(2)
    await store.move('a', -1)
    expect((await db.feeds.get('a'))?.sortOrder).toBe(1)
    await store.move('a', -1)
    expect((await db.feeds.get('a'))?.sortOrder).toBe(1)
  })

  it('批量修改分类与批量删除会清理关联文章', async () => {
    await db.feeds.bulkAdd([
      makeFeed('a', 'A', 'https://a.example/feed', 1),
      makeFeed('b', 'B', 'https://b.example/feed', 2),
    ])
    await db.articles.bulkAdd([
      { id: 'a::1', feedId: 'a', guid: '1', title: 'A1', link: '', description: '', content: '', author: '', publishedAt: 1, fetchedAt: 1, isRead: false, isStarred: false, lastReadAt: null, imageUrl: '', enclosureUrl: '', sourceType: 'rss' },
      { id: 'b::1', feedId: 'b', guid: '1', title: 'B1', link: '', description: '', content: '', author: '', publishedAt: 1, fetchedAt: 1, isRead: false, isStarred: false, lastReadAt: null, imageUrl: '', enclosureUrl: '', sourceType: 'rss' },
    ] as Article[])
    const categories = useCategoryStore()
    await categories.load()
    const store = useFeedStore()
    await store.load()
    const articles = useArticleStore()
    await articles.load()

    await store.batchSetCategory(['a', 'b'], 'dev')
    expect((await db.feeds.get('b'))?.categoryId).toBe('dev')
    await store.batchRemove(['a', 'b'])
    expect(store.feeds).toHaveLength(0)
    expect(await db.articles.count()).toBe(0)
  })

  it('分类顺序可调整', async () => {
    const categories = useCategoryStore()
    await categories.load()
    const first = categories.categories[0]
    await categories.move(first.id, 1)
    expect(categories.categories[1].id).toBe(first.id)
    expect((await db.categories.get(first.id))?.sortOrder).toBe(2)
  })

  it('全部刷新按并发数执行并逐源回报进度', async () => {
    await db.feeds.bulkAdd([
      makeFeed('a', 'A', 'https://a.example/feed', 1),
      makeFeed('b', 'B', 'https://b.example/feed', 2),
      makeFeed('c', 'C', 'https://c.example/feed', 3),
      makeFeed('d', 'D', 'https://d.example/feed', 4),
    ])
    let active = 0
    let maxActive = 0
    const impl = vi.fn(async () => {
      active += 1
      maxActive = Math.max(maxActive, active)
      await new Promise((resolve) => setTimeout(resolve, 10))
      active -= 1
      return new Response(JSON.stringify(response()), { status: 200 })
    })
    vi.stubGlobal('fetch', impl)

    const store = useFeedStore()
    await store.load()
    const progress: string[] = []
    const result = await store.refreshAll({
      concurrency: 2,
      onProgress: (p) => progress.push(`${p.title}:${p.done}/${p.total}`),
    })
    expect(result).toEqual({ success: 4, failed: 0 })
    expect(maxActive).toBeLessThanOrEqual(2)
    expect(maxActive).toBeGreaterThan(1)
    expect(progress).toHaveLength(4)
    expect(progress[3]).toContain('4/4')
    expect((await db.feeds.get('d'))?.lastError).toBeNull()
  })
})
