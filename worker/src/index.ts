import { parseSource } from './parser'
import { discoverFeeds } from './discover'
import {
  ProxyError, fetchWithPolicy, readLimitedText, checkRateLimit, DEFAULT_POLICY,
} from './security'

interface Env {
  ALLOWED_ORIGIN?: string
  RSS_TIMEOUT_MS?: string
  RSS_MAX_BYTES?: string
  RSS_RATE_LIMIT?: string
  RSS_DNS_CHECK?: string
}

function numberFrom(value: string | undefined, fallback: number): number {
  const parsed = Number(value)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback
}

function json(body: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...extra,
    },
  })
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = env.ALLOWED_ORIGIN || '*'
    const cors = {
      'access-control-allow-origin': origin,
      'access-control-allow-methods': 'GET, OPTIONS',
      'access-control-allow-headers': 'Content-Type',
      'access-control-max-age': '86400',
      vary: 'Origin',
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors })
    }
    if (request.method !== 'GET') {
      return json({ error: 'METHOD_NOT_ALLOWED', message: '仅支持 GET 与 OPTIONS' }, 405, cors)
    }

    const url = new URL(request.url)
    if (url.pathname === '/api/rss/health') {
      return json({
        ok: true,
        service: 'feed-hub-rss-proxy',
        version: '2.0.0',
        capabilities: ['fetch', 'discover', 'rss2', 'rss1', 'atom', 'json', 'github', 'youtube'],
        time: new Date().toISOString(),
      }, 200, cors)
    }
    const isFetch = url.pathname === '/api/rss/fetch'
    const isDiscover = url.pathname === '/api/rss/discover'
    if (!isFetch && !isDiscover) {
      return json({ error: 'NOT_FOUND', message: '接口不存在' }, 404, cors)
    }

    try {
      const clientIp = request.headers.get('cf-connecting-ip')
        || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
        || 'unknown'
      checkRateLimit(clientIp, numberFrom(env.RSS_RATE_LIMIT, 30))

      const target = url.searchParams.get('url')
      if (!target) throw new ProxyError('INVALID_URL', '缺少 url 参数')

      const policy = {
        timeoutMs: numberFrom(env.RSS_TIMEOUT_MS, DEFAULT_POLICY.timeoutMs),
        maxBytes: numberFrom(env.RSS_MAX_BYTES, DEFAULT_POLICY.maxBytes),
        dnsCheck: env.RSS_DNS_CHECK !== 'false',
      }

      if (isDiscover) {
        const result = await discoverFeeds(target, policy)
        return json(result, 200, { ...cors, 'cache-control': 'public, max-age=3600' })
      }

      const { response, finalUrl } = await fetchWithPolicy(target, policy)
      if (!response.ok) {
        throw new ProxyError('UPSTREAM_ERROR', `目标站点返回 HTTP ${response.status}`, 502)
      }

      const body = await readLimitedText(response, numberFrom(env.RSS_MAX_BYTES, DEFAULT_POLICY.maxBytes))
      const result = parseSource(body, finalUrl)
      return json(result, 200, {
        ...cors,
        'cache-control': 'public, max-age=300',
      })
    } catch (error) {
      if (error instanceof ProxyError) {
        return json({ error: error.code, message: error.message }, error.status, cors)
      }
      return json({ error: 'INTERNAL', message: '代理服务内部错误' }, 500, cors)
    }
  },
}
