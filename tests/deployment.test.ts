import { describe, expect, it, vi } from 'vitest'
import router from '@/router'
import { discoverFeeds, fetchFeed, health } from '@/services/rssProxy'
import wranglerRaw from '../wrangler.jsonc?raw'

describe('一体化部署配置', () => {
  it('Wrangler 统一入口声明静态资源 SPA 回退与 API 优先', () => {
    expect(wranglerRaw).toContain('"main": "./worker/src/index.ts"')
    expect(wranglerRaw).toContain('"not_found_handling": "single-page-application"')
    expect(wranglerRaw).toContain('"/api/*"')
    expect(wranglerRaw).not.toContain('workers_dev_route')
  })

  it('前端页面路由包含约定路径', () => {
    expect(router.resolve('/').name).toBe('all')
    expect(router.resolve('/feeds').name).toBe('feeds')
    expect(router.resolve('/favorites').name).toBe('favorites')
    expect(router.resolve('/settings').name).toBe('settings')
    expect(router.getRoutes().find((route) => route.path === '/starred')?.redirect).toBe('/favorites')
  })

  it('所有 API 使用同源相对路径', async () => {
    const urls: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      urls.push(String(input))
      return new Response(JSON.stringify({ ok: true, feed: {}, items: [], candidates: [] }), { status: 200 })
    }))

    try {
      await health()
      await fetchFeed('https://example.com/feed')
      await discoverFeeds('https://example.com')
    } catch {
      // 响应体简化，只检查请求地址
    }
    expect(urls).toEqual([
      '/api/rss/health',
      '/api/rss/fetch?url=https%3A%2F%2Fexample.com%2Ffeed',
      '/api/rss/discover?url=https%3A%2F%2Fexample.com',
    ])
    expect(urls.every((url) => url.startsWith('/api/rss/'))).toBe(true)
    vi.unstubAllGlobals()
  })
})
