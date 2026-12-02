import type { FeedCandidate, FetchFeedResult } from '@/types'

const ERROR_MESSAGES: Record<string, string> = {
  INVALID_URL: '订阅地址无效，请检查后重试',
  UNSAFE_URL: '出于安全原因，该地址不允许访问',
  RATE_LIMITED: '请求过于频繁，请稍后再试',
  TIMEOUT: '请求超时，请稍后重试',
  RESPONSE_TOO_LARGE: '订阅内容过大，无法处理',
  INVALID_FORMAT: '无法识别 RSS / Atom / JSON Feed 格式',
  NO_FEEDS_FOUND: '未在该网站发现可用的订阅地址',
  EMPTY_FEED: '订阅源暂无文章',
  FETCH_FAILED: '获取订阅失败，请检查地址或稍后重试',
  TOO_MANY_REDIRECTS: '重定向次数过多',
}

export class FeedFetchError extends Error {
  code: string
  constructor(code: string, message?: string) {
    super(message || ERROR_MESSAGES[code] || '获取订阅失败')
    this.name = 'FeedFetchError'
    this.code = code
  }
}

export function getWorkerBaseUrl(): string {
  const configured = import.meta.env.VITE_WORKER_URL as string | undefined
  if (configured) return configured.replace(/\/+$/, '')
  if (import.meta.env.DEV) return 'http://localhost:8787'
  return ''
}

export async function health(): Promise<{ ok: boolean }> {
  const res = await fetch(`${getWorkerBaseUrl()}/api/rss/health`)
  if (!res.ok) throw new FeedFetchError('FETCH_FAILED')
  return (await res.json()) as { ok: boolean }
}

/** 浏览器只与自己的 Worker 通信；Worker 负责校验目标地址并抓取公开订阅。 */
export async function fetchFeed(url: string, signal?: AbortSignal): Promise<FetchFeedResult> {
  const endpoint = `${getWorkerBaseUrl()}/api/rss/fetch?url=${encodeURIComponent(url)}`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 25_000)
  if (signal) {
    signal.addEventListener('abort', () => controller.abort(), { once: true })
    if (signal.aborted) controller.abort()
  }

  try {
    const response = await fetch(endpoint, { signal: controller.signal, headers: { Accept: 'application/json' } })
    const payload = await response.json().catch(() => ({}))

    if (!response.ok) {
      const code = typeof payload.error === 'string' ? payload.error : 'FETCH_FAILED'
      const detail = typeof payload.message === 'string' ? payload.message : undefined
      throw new FeedFetchError(code, detail || ERROR_MESSAGES[code])
    }

    if (!payload || typeof payload !== 'object' || !payload.feed || !Array.isArray(payload.items)) {
      throw new FeedFetchError('INVALID_FORMAT')
    }
    return payload as FetchFeedResult
  } catch (error) {
    if (error instanceof FeedFetchError) throw error
    if (error instanceof DOMException && error.name === 'AbortError') throw new FeedFetchError('TIMEOUT')
    if (error instanceof TypeError) throw new FeedFetchError('FETCH_FAILED', '无法连接代理服务，请检查网络或 Worker 地址')
    throw error
  } finally {
    clearTimeout(timer)
  }
}

/** 输入网站地址，由 Worker 解析页面中的 RSS / Atom / JSON Feed 链接。 */
export async function discoverFeeds(url: string, signal?: AbortSignal): Promise<FeedCandidate[]> {
  const endpoint = `${getWorkerBaseUrl()}/api/rss/discover?url=${encodeURIComponent(url)}`
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 20_000)
  if (signal) {
    signal.addEventListener('abort', () => controller.abort(), { once: true })
    if (signal.aborted) controller.abort()
  }

  try {
    const response = await fetch(endpoint, { signal: controller.signal, headers: { Accept: 'application/json' } })
    const payload = await response.json().catch(() => ({}))
    if (!response.ok) {
      const code = typeof payload.error === 'string' ? payload.error : 'FETCH_FAILED'
      throw new FeedFetchError(code, typeof payload.message === 'string' ? payload.message : undefined)
    }
    if (!Array.isArray(payload.candidates)) throw new FeedFetchError('NO_FEEDS_FOUND')
    return payload.candidates as FeedCandidate[]
  } catch (error) {
    if (error instanceof FeedFetchError) throw error
    if (error instanceof DOMException && error.name === 'AbortError') throw new FeedFetchError('TIMEOUT')
    if (error instanceof TypeError) throw new FeedFetchError('FETCH_FAILED', '无法连接代理服务，请检查网络或 Worker 地址')
    throw error
  } finally {
    clearTimeout(timer)
  }
}
