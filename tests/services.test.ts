import { describe, expect, it } from 'vitest'
import { buildOpml, parseOpml } from '@/services/opml'
import { htmlToText, sanitizeHtml } from '@/utils/sanitize'
import { normalizeFeedUrl } from '@/utils/url'
import type { Category, Feed } from '@/types'

const OPML = `<?xml version="1.0" encoding="UTF-8"?>
<opml version="2.0"><head><title>订阅</title></head><body>
  <outline text="科技" title="科技">
    <outline text="源 A" title="源 A" type="rss" xmlUrl="https://a.example.com/feed" htmlUrl="https://a.example.com" />
  </outline>
  <outline text="源 B" xmlUrl="https://b.example.com/rss" />
</body></opml>`

describe('OPML', () => {
  it('解析文件夹分类与订阅地址', () => {
    const feeds = parseOpml(OPML)
    expect(feeds).toHaveLength(2)
    expect(feeds[0]).toMatchObject({
      title: '源 A', xmlUrl: 'https://a.example.com/feed', htmlUrl: 'https://a.example.com', category: '科技',
    })
    expect(feeds[1].category).toBe('')
  })

  it('导出保留分类结构并可再次导入', () => {
    const categories: Category[] = [{ id: 'tech', name: '科技', sortOrder: 1, createdAt: 0 }]
    const feeds: Feed[] = [{
      id: '1', title: '源 A & B', url: 'https://a.example.com/feed', description: '', siteUrl: 'https://a.example.com',
      categoryId: 'tech', sortOrder: 1, lastFetchedAt: null, createdAt: 0, updatedAt: 0, lastError: null, sourceType: 'rss',
    }]
    const xml = buildOpml(feeds, categories)
    expect(xml).toContain('<opml version="2.0">')
    expect(xml).toContain('源 A &amp; B')
    const parsed = parseOpml(xml)
    expect(parsed[0].category).toBe('科技')
  })

  it('拒绝非 OPML 文件', () => {
    expect(() => parseOpml('<html><body>hi</body></html>')).toThrow(/OPML/)
    expect(() => parseOpml('<opml>')).toThrow(/XML/)
  })
})

describe('HTML 安全清理', () => {
  it('移除脚本与事件属性，为外链和外图添加安全属性', () => {
    const html = '<p onclick="alert(1)">你好<a href="https://example.com">链接</a><script>alert(2)</script><img src="https://img.example.com/x.jpg" onerror="alert(3)"></p>'
    const clean = sanitizeHtml(html)
    expect(clean).not.toContain('<script')
    expect(clean).not.toContain('onclick')
    expect(clean).not.toContain('onerror')
    expect(clean).toContain('rel="noopener noreferrer nofollow"')
    expect(clean).toContain('loading="lazy"')
    expect(clean).toContain('referrerpolicy="no-referrer"')
    expect(htmlToText(html)).toContain('你好链接')
  })

  it('过滤 javascript: 链接与本地图片', () => {
    const clean = sanitizeHtml('<a href="javascript:alert(1)">危险</a><img src="file:///etc/passwd">')
    expect(clean).not.toContain('javascript:')
    expect(clean).not.toContain('file:')
  })
})

describe('订阅地址输入', () => {
  it('补全 https 并移除 hash', () => {
    expect(normalizeFeedUrl('example.com/feed#top')).toBe('https://example.com/feed')
    expect(() => normalizeFeedUrl('ftp://example.com')).toThrow(/http/)
  })
})
