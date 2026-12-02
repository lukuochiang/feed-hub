import { describe, expect, it, vi } from 'vitest'
import { parseQuery, searchArticles } from '@/utils/search'
import { selectArticles } from '@/utils/articles'
import { discoverFeeds } from '@/services/rssProxy'
import { FEED_DIRECTORY } from '@/services/directory'
import type { Article, Feed } from '@/types'

const feed: Feed = {
  id: 'f1', title: '科技源', url: 'https://example.com/feed', description: '', siteUrl: 'https://example.com',
  categoryId: 'tech', sortOrder: 1, lastFetchedAt: null, createdAt: 0, updatedAt: 0, lastError: null, sourceType: 'rss',
}

function article(id: string, title: string, description: string, content = ''): Article {
  return {
    id, feedId: 'f1', guid: id, title, link: `https://example.com/${id}`,
    description, content, author: '', publishedAt: 1000 - Number(id), fetchedAt: 1000,
    isRead: false, isStarred: false, lastReadAt: null, imageUrl: '', enclosureUrl: '', sourceType: 'rss',
  }
}

const articles = [
  article('1', 'Rust 语言发布', '<p>版本更新</p>', '<p>Rust 1.100 发布</p>'),
  article('2', '前端周刊', '<p>包含 Rust 工具链介绍</p>'),
  article('3', '早餐食谱', '<p>牛奶与面包</p>'),
]

describe('本地全文检索', () => {
  it('解析多关键词与引号短语', () => {
    expect(parseQuery('rust 工具 "前端 周刊"')).toEqual(['rust', '工具', '前端 周刊'])
  })

  it('多关键词 AND 匹配，标题权重高于正文', () => {
    const result = searchArticles(articles, [feed], 'rust 发布')
    expect(result.map((a) => a.id)).toEqual(['1'])
    expect(searchArticles(articles, [feed], 'rust').map((a) => a.id)).toEqual(['1', '2'])
    expect(searchArticles(articles, [feed], '"牛奶与面包"').map((a) => a.id)).toEqual(['3'])
  })

  it('可搜索作者与来源名称，空查询返回全部', () => {
    expect(searchArticles([{ ...articles[0], author: '张三' }], [feed], '张三').map((a) => a.id)).toEqual(['1'])
    expect(searchArticles(articles, [feed], '')).toHaveLength(3)
  })

  it('排除关键词过滤标题与摘要', () => {
    const result = selectArticles(articles, { view: 'all', excludeKeywords: ['早餐'] })
    expect(result.map((a) => a.id)).toEqual(['1', '2'])
  })
})

describe('订阅目录与服务', () => {
  it('目录地址真实且唯一，覆盖多种来源类型', () => {
    const urls = FEED_DIRECTORY.map((f) => f.url)
    expect(new Set(urls).size).toBe(urls.length)
    expect(urls.every((url) => url.startsWith('https://'))).toBe(true)
    expect(new Set(FEED_DIRECTORY.map((f) => f.sourceType))).toEqual(
      new Set(['rss', 'json', 'github', 'youtube']),
    )
  })

  it('discoverFeeds 将 Worker 返回的候选映射为本地模型', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      siteUrl: 'https://site.example',
      candidates: [{ url: 'https://site.example/feed.xml', title: 'RSS', type: 'application/rss+xml' }],
    }), { status: 200 })))
    const candidates = await discoverFeeds('https://site.example')
    expect(candidates[0]).toMatchObject({ url: 'https://site.example/feed.xml', title: 'RSS' })
    vi.unstubAllGlobals()
  })
})
