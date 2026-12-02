import { describe, expect, it, vi } from 'vitest'
import manifestRaw from '../public/manifest.webmanifest?raw'
import sw from '../public/sw.js?raw'
import html from '../index.html?raw'
import { registerServiceWorker } from '@/services/pwa'

const manifest = JSON.parse(manifestRaw) as {
  name: string
  display: string
  start_url: string
  icons: { src: string; sizes: string }[]
}

describe('PWA', () => {
  it('manifest 提供可安装的独立应用配置与图标', () => {
    expect(manifest.display).toBe('standalone')
    expect(manifest.start_url).toBe('/')
    expect(manifest.name).toContain('Feed Hub')
    expect(manifest.icons.map((icon) => icon.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']))
    expect(html).toContain('rel="manifest"')
  })

  it('Service Worker 缓存应用外壳但不缓存 API 与第三方内容', () => {
    expect(sw).toContain('APP_SHELL')
    expect(sw).toContain("url.pathname.startsWith('/api/')")
    expect(sw).toContain('skipWaiting')
    expect(sw).toContain("caches.match('/index.html')")
  })

  it('注册函数可注册 /sw.js', () => {
    const register = vi.fn(async () => ({}) as ServiceWorkerRegistration)
    Object.defineProperty(window.navigator, 'serviceWorker', { value: { register }, configurable: true })
    registerServiceWorker(true)
    expect(register).toHaveBeenCalledWith('/sw.js')
  })
})
