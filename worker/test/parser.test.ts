import { describe, expect, it } from 'vitest'
import { parseFeedXml, parseSource, parseDateValue, sourceTypeForUrl } from '../src/parser'
import { ProxyError } from '../src/security'

const RSS2 = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:content="http://purl.org/rss/1.0/modules/content/" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel>
    <title>测试源</title><link>https://example.com</link><description>订阅描述</description>
    <item>
      <title>第一篇文章</title>
      <link>https://example.com/a</link>
      <guid>guid-1</guid>
      <pubDate>Tue, 01 Dec 2026 10:00:00 GMT</pubDate>
      <dc:creator>作者甲</dc:creator>
      <description><![CDATA[<p>摘要</p>]]></description>
      <content:encoded><![CDATA[<p>正文内容<script>alert(1)</script></p>]]></content:encoded>
      <enclosure url="https://example.com/a.mp3" type="audio/mpeg" />
    </item>
  </channel>
</rss>`

const RSS1 = `<?xml version="1.0"?>
<rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns="http://purl.org/rss/1.0/" xmlns:dc="http://purl.org/dc/elements/1.1/">
  <channel rdf:about="https://example.com/rdf"><title>RDF 源</title><link>https://example.com</link><description>RDF 描述</description></channel>
  <item rdf:about="https://example.com/rdf-1">
    <title>RDF 文章</title><link>https://example.com/rdf-1</link>
    <dc:date>2026-12-01T09:00:00Z</dc:date><dc:creator>张三</dc:creator>
    <description>RDF 摘要</description>
  </item>
</rdf:RDF>`

const ATOM = `<?xml version="1.0"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Atom 源</title><subtitle>原子描述</subtitle>
  <link href="https://example.com/" rel="alternate" />
  <link href="https://example.com/atom.xml" rel="self" />
  <updated>2026-12-01T00:00:00Z</updated>
  <entry>
    <title>Atom 文章</title>
    <link href="https://example.com/atom-1" rel="alternate" />
    <id>urn:atom:1</id>
    <published>2026-11-30T12:00:00Z</published>
    <summary type="html">&lt;p&gt;摘要&lt;/p&gt;</summary>
    <content type="html">&lt;p&gt;正文&lt;/p&gt;</content>
    <author><name>李四</name></author>
  </entry>
</feed>`

describe('RSS / Atom 解析', () => {
  it('解析 RSS 2.0 的 CDATA、命名空间、作者和 enclosure', () => {
    const result = parseFeedXml(RSS2, 'https://example.com/feed', 1700000000000)
    expect(result.format).toBe('rss2')
    expect(result.feed).toMatchObject({ title: '测试源', description: '订阅描述', siteUrl: 'https://example.com' })
    expect(result.items).toHaveLength(1)
    expect(result.items[0]).toMatchObject({
      guid: 'guid-1',
      title: '第一篇文章',
      link: 'https://example.com/a',
      author: '作者甲',
      description: '<p>摘要</p>',
      content: '<p>正文内容<script>alert(1)</script></p>',
      enclosureUrl: 'https://example.com/a.mp3',
      publishedAt: Date.parse('Tue, 01 Dec 2026 10:00:00 GMT'),
    })
    expect(result.fetchedAt).toBe(1700000000000)
  })

  it('解析 RSS 1.0 / RDF 的 dc 字段与 rdf:about', () => {
    const result = parseFeedXml(RSS1, 'https://example.com/rdf')
    expect(result.format).toBe('rss1')
    expect(result.feed.title).toBe('RDF 源')
    expect(result.items[0]).toMatchObject({
      guid: 'https://example.com/rdf-1',
      link: 'https://example.com/rdf-1',
      title: 'RDF 文章',
      author: '张三',
      description: 'RDF 摘要',
      publishedAt: Date.parse('2026-12-01T09:00:00Z'),
    })
  })

  it('解析 Atom 的 alternate link、id、作者与 HTML 实体', () => {
    const result = parseFeedXml(ATOM, 'https://example.com/atom.xml')
    expect(result.format).toBe('atom')
    expect(result.feed).toMatchObject({ title: 'Atom 源', description: '原子描述', siteUrl: 'https://example.com/' })
    expect(result.items[0]).toMatchObject({
      guid: 'urn:atom:1',
      title: 'Atom 文章',
      link: 'https://example.com/atom-1',
      author: '李四',
      description: '<p>摘要</p>',
      content: '<p>正文</p>',
      publishedAt: Date.parse('2026-11-30T12:00:00Z'),
    })
  })

  it('拒绝 HTML 页面与未知格式', () => {
    expect(() => parseFeedXml('<html><body>not a feed</body></html>', 'https://example.com'))
      .toThrowError(ProxyError)
    expect(() => parseFeedXml('{"items": []}', 'https://example.com'))
      .toThrowError(ProxyError)
  })

  it('支持包含大量 HTML 转义实体的真实 Atom 正文', () => {
    const content = '&lt;p&gt;正文&lt;/p&gt;'.repeat(400)
    const xml = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom"><title>大量实体</title><entry><title>长文</title><id>long-1</id><content type="html">${content}</content></entry></feed>`
    const result = parseFeedXml(xml, 'https://example.com/feed')
    expect(result.format).toBe('atom')
    expect(result.items[0].content).toContain('<p>正文</p>')
  })

  it('解析 JSON Feed 1.1 并映射为统一文章结构', () => {
    const json = JSON.stringify({
      version: 'https://jsonfeed.org/version/1.1',
      title: 'JSON 源', description: 'JSON 描述', home_page_url: 'https://json.example.com',
      authors: [{ name: '站长' }],
      items: [{
        id: 'json-1', url: 'https://json.example.com/post', title: 'JSON 文章',
        summary: '摘要', content_html: '<p>正文</p>', date_published: '2026-12-02T08:00:00Z',
        image: 'https://json.example.com/cover.jpg',
        attachments: [{ url: 'https://json.example.com/a.mp3', mime_type: 'audio/mpeg' }],
      }],
    })
    const result = parseSource(json, 'https://json.example.com/feed.json')
    expect(result.format).toBe('json')
    expect(result.sourceType).toBe('json')
    expect(result.feed.siteUrl).toBe('https://json.example.com')
    expect(result.items[0]).toMatchObject({
      guid: 'json-1', title: 'JSON 文章', author: '站长', content: '<p>正文</p>',
      imageUrl: 'https://json.example.com/cover.jpg', enclosureUrl: 'https://json.example.com/a.mp3',
      publishedAt: Date.parse('2026-12-02T08:00:00Z'),
    })
  })

  it('YouTube 订阅按视频 ID 去重并提取缩略图', () => {
    const xml = `<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom" xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns:media="http://search.yahoo.com/mrss/">
      <title>频道</title><entry><title>视频标题</title><link href="https://www.youtube.com/watch?v=abc123" rel="alternate"/>
      <id>yt:video:abc123</id><yt:videoId>abc123</yt:videoId><published>2026-12-02T10:00:00Z</published>
      <author><name>频道作者</name></author>
      <media:group><media:description>视频描述</media:description><media:thumbnail url="https://i.ytimg.com/vi/abc123/hqdefault.jpg"/></media:group>
      </entry></feed>`
    const result = parseSource(xml, 'https://www.youtube.com/feeds/videos.xml?channel_id=UC123')
    expect(result.sourceType).toBe('youtube')
    expect(result.items[0]).toMatchObject({
      guid: 'youtube:abc123', link: 'https://www.youtube.com/watch?v=abc123',
      author: '频道作者', description: '视频描述',
      imageUrl: 'https://i.ytimg.com/vi/abc123/hqdefault.jpg',
    })
    expect(sourceTypeForUrl('https://github.com/foo/bar/releases.atom')).toBe('github')
    expect(sourceTypeForUrl('https://example.com/feed')).toBe('rss')
  })

  it('缺发布时间时保持 null；脚本内容原样返回，由前端消毒', () => {
    const xml = `<rss><channel><title>x</title><item><title>无日期</title><guid>g</guid></item></channel></rss>`
    const result = parseFeedXml(xml, 'https://example.com/feed')
    expect(result.items[0].publishedAt).toBeNull()
    expect(parseDateValue('')).toBeNull()
  })
})
