import { describe, expect, it, vi } from 'vitest'
import { discoverFeeds } from '../src/discover'
import { ProxyError, type SecurityPolicy } from '../src/security'

function htmlResponse(html: string): SecurityPolicy['fetchImpl'] {
  return vi.fn(async () => new Response(html, { status: 200 })) as unknown as SecurityPolicy['fetchImpl']
}

describe('订阅自动发现', () => {
  it('从 link 与 a 标签提取订阅地址，解析相对路径并去重', async () => {
    const html = `<html><head>
      <link rel="alternate" type="application/rss+xml" title="RSS" href="/feed.xml">
      <link rel="alternate" type="application/atom+xml" href="https://cdn.example.com/atom.xml">
      <link rel="stylesheet" href="/style.css">
      </head><body><a href="/feed.xml">RSS</a><a href="/rss">订阅</a></body></html>`
    const result = await discoverFeeds('https://site.example/', { dnsCheck: false, fetchImpl: htmlResponse(html) })
    expect(result.candidates.map((c) => c.url)).toEqual([
      'https://site.example/feed.xml',
      'https://cdn.example.com/atom.xml',
    ])
    expect(result.candidates[0].type).toBe('application/rss+xml')
  })

  it('没有 link 标签时回退扫描页面中的订阅链接', async () => {
    const html = '<html><body><a href="/rss.xml">RSS 订阅</a></body></html>'
    const result = await discoverFeeds('https://site.example/', { dnsCheck: false, fetchImpl: htmlResponse(html) })
    expect(result.candidates[0]).toMatchObject({ url: 'https://site.example/rss.xml', title: 'RSS 订阅' })
  })

  it('跳过内网目标地址，且无候选时返回明确错误', async () => {
    const html = '<link rel="alternate" type="application/rss+xml" href="http://127.0.0.1/secret.xml">'
    await expect(discoverFeeds('https://site.example/', { dnsCheck: false, fetchImpl: htmlResponse(html) }))
      .rejects.toMatchObject({ code: 'NO_FEEDS_FOUND' })

    await expect(discoverFeeds('https://empty.example/', { dnsCheck: false, fetchImpl: htmlResponse('<html></html>') }))
      .rejects.toBeInstanceOf(ProxyError)
  })
})
