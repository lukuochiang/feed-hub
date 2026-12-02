import { afterEach, describe, expect, it, vi } from 'vitest'
import worker from '../src/index'

const RSS = `<?xml version="1.0"?><rss version="2.0"><channel><title>示例源</title><link>https://example.com</link><description>描述</description><item><title>文章</title><link>https://example.com/1</link><guid>1</guid></item></channel></rss>`

const env = {
  ALLOWED_ORIGIN: '*',
  RSS_TIMEOUT_MS: '5000',
  RSS_MAX_BYTES: '100000',
  RSS_RATE_LIMIT: '20',
  RSS_DNS_CHECK: 'true',
}

const originalFetch = globalThis.fetch

function stubFetch(): void {
  const stub = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    if (url.includes('cloudflare-dns.com')) {
      return new Response(JSON.stringify({ Answer: [{ data: '93.184.216.34' }] }), {
        status: 200, headers: { 'content-type': 'application/dns-json' },
      })
    }
    if (url.includes('example.com/feed')) {
      return new Response(RSS, { status: 200, headers: { 'content-type': 'application/rss+xml' } })
    }
    if (url.includes('site.example')) {
      return new Response('<html><head><link rel="alternate" type="application/rss+xml" href="/feed.xml"></head></html>', { status: 200 })
    }
    if (url.includes('json.example')) {
      return new Response(JSON.stringify({
        version: 'https://jsonfeed.org/version/1.1', title: 'JSON 源',
        items: [{ id: 'j1', title: '文章' }],
      }), { status: 200 })
    }
    return new Response('not found', { status: 404 })
  }) as unknown as ReturnType<typeof vi.fn>
  globalThis.fetch = stub as unknown as typeof globalThis.fetch
}

afterEach(() => {
  globalThis.fetch = originalFetch
  vi.restoreAllMocks()
})

describe('Worker 接口', () => {
  it('处理 OPTIONS 并限制请求方法', async () => {
    const options = await worker.fetch(new Request('https://worker.test/api/rss/fetch', { method: 'OPTIONS' }), env)
    expect(options.status).toBe(204)
    expect(options.headers.get('access-control-allow-origin')).toBe('*')
    expect(options.headers.get('access-control-allow-methods')).toContain('GET')

    const post = await worker.fetch(new Request('https://worker.test/api/rss/fetch', { method: 'POST' }), env)
    expect(post.status).toBe(405)
  })

  it('health 接口正常，未知路径 404', async () => {
    const health = await worker.fetch(new Request('https://worker.test/api/rss/health'), env)
    expect(health.status).toBe(200)
    expect((await health.json() as { ok: boolean }).ok).toBe(true)

    const missing = await worker.fetch(new Request('https://worker.test/unknown'), env)
    expect(missing.status).toBe(404)
  })

  it('成功代理并解析订阅，返回规范化 JSON', async () => {
    stubFetch()
    const target = 'https://example.com/feed'
    const response = await worker.fetch(
      new Request(`https://worker.test/api/rss/fetch?url=${encodeURIComponent(target)}`, {
        headers: { 'cf-connecting-ip': 'worker-test-1' },
      }),
      env,
    )
    expect(response.status).toBe(200)
    expect(response.headers.get('access-control-allow-origin')).toBe('*')
    const data = await response.json() as { feed: { title: string }; items: { title: string }[]; format: string }
    expect(data.feed.title).toBe('示例源')
    expect(data.items[0].title).toBe('文章')
    expect(data.format).toBe('rss2')
  })

  it('缺少参数与内网地址返回结构化错误', async () => {
    const missing = await worker.fetch(
      new Request('https://worker.test/api/rss/fetch', { headers: { 'cf-connecting-ip': 'worker-test-2' } }), env,
    )
    expect(missing.status).toBe(400)
    expect((await missing.json() as { error: string }).error).toBe('INVALID_URL')

    stubFetch()
    const unsafe = await worker.fetch(
      new Request(`https://worker.test/api/rss/fetch?url=${encodeURIComponent('http://127.0.0.1/secret')}`, {
        headers: { 'cf-connecting-ip': 'worker-test-3' },
      }), env,
    )
    expect(unsafe.status).toBe(403)
    expect((await unsafe.json() as { error: string }).error).toBe('UNSAFE_URL')
  })

  it('目标站点非 200 时返回 UPSTREAM_ERROR', async () => {
    stubFetch()
    const response = await worker.fetch(
      new Request(`https://worker.test/api/rss/fetch?url=${encodeURIComponent('https://example.com/missing')}`, {
        headers: { 'cf-connecting-ip': 'worker-test-4' },
      }), env,
    )
    expect(response.status).toBe(502)
    expect((await response.json() as { error: string }).error).toBe('UPSTREAM_ERROR')
  })

  it('支持 JSON Feed 与订阅发现接口', async () => {
    stubFetch()
    const jsonFeed = await worker.fetch(
      new Request(`https://worker.test/api/rss/fetch?url=${encodeURIComponent('https://json.example/feed.json')}`, {
        headers: { 'cf-connecting-ip': 'worker-test-5' },
      }), env,
    )
    expect(jsonFeed.status).toBe(200)
    const parsed = await jsonFeed.json() as { format: string; sourceType: string; feed: { title: string } }
    expect(parsed).toMatchObject({ format: 'json', sourceType: 'json', feed: { title: 'JSON 源' } })

    const discovered = await worker.fetch(
      new Request(`https://worker.test/api/rss/discover?url=${encodeURIComponent('https://site.example/')}`, {
        headers: { 'cf-connecting-ip': 'worker-test-6' },
      }), env,
    )
    expect(discovered.status).toBe(200)
    const result = await discovered.json() as { candidates: { url: string }[] }
    expect(result.candidates[0].url).toBe('https://site.example/feed.xml')
  })

  it('health 暴露新版本与能力清单', async () => {
    const response = await worker.fetch(new Request('https://worker.test/api/rss/health'), env)
    const data = await response.json() as { version: string; capabilities: string[] }
    expect(data.version).toBe('2.0.0')
    expect(data.capabilities).toContain('youtube')
  })
})
