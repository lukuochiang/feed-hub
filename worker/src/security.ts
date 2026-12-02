export class ProxyError extends Error {
  code: string
  status: number

  constructor(code: string, message: string, status = 400) {
    super(message)
    this.name = 'ProxyError'
    this.code = code
    this.status = status
  }
}

export interface SecurityPolicy {
  maxRedirects: number
  timeoutMs: number
  maxBytes: number
  dnsCheck: boolean
  fetchImpl: typeof fetch
  now: () => number
}

export const DEFAULT_POLICY: SecurityPolicy = {
  maxRedirects: 3,
  timeoutMs: 12_000,
  maxBytes: 2 * 1024 * 1024,
  dnsCheck: true,
  fetchImpl: (input, init) => fetch(input, init),
  now: () => Date.now(),
}

const DNS_CACHE = new Map<string, { ips: string[]; expires: number }>()
const RATE_BUCKETS = new Map<string, { count: number; reset: number }>()

export function normalizeHost(hostname: string): string {
  return hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '')
}

export function isIpv4Literal(host: string): boolean {
  const parts = host.split('.')
  return parts.length === 4 && parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) <= 255)
}

/** 覆盖回环、私有网段、链路本地、云元数据、保留与组播地址。 */
export function isPrivateIpv4(host: string): boolean {
  if (!isIpv4Literal(host)) return false
  const [a, b, c] = host.split('.').map(Number)
  if (a === 0 || a === 10 || a === 127) return true
  if (a === 100 && b >= 64 && b <= 127) return true
  if (a === 169 && b === 254) return true
  if (a === 172 && b >= 16 && b <= 31) return true
  if (a === 192 && b === 168) return true
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true
  if (a === 198 && (b === 18 || b === 19)) return true
  if (a === 198 && b === 51 && c === 100) return true
  if (a === 203 && b === 0 && c === 113) return true
  return a >= 224
}

export function isIpv6Literal(host: string): boolean {
  return host.includes(':') && !/[^\da-f:.]/i.test(host)
}

export function isPrivateIpv6(host: string): boolean {
  const h = host.toLowerCase()
  if (/^::ffff:/.test(h) || /^::\d+\./.test(h)) return true
  if (h === '::' || h === '::1') return true
  if (/^f[cd]/.test(h)) return true // fc00::/7 唯一本地地址
  if (/^fe[89ab]/.test(h)) return true // fe80::/10 链路本地
  if (/^2001:0?db8:/.test(h)) return true // 文档示例地址
  if (/^64:ff9b:/.test(h)) return true // NAT64 保留前缀
  return false
}

export function isPrivateIp(host: string): boolean {
  return isPrivateIpv4(host) || isPrivateIpv6(host)
}

function isBlockedHostname(host: string): boolean {
  const h = normalizeHost(host)
  if (isIpLiteral(host)) return false
  if (!h.includes('.')) return true
  if (h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local')
    || h.endsWith('.internal') || h.endsWith('.home.arpa')) return true
  if (h.endsWith('.workers.dev') || h === 'workers.cloudflare.com'
    || h === 'api.cloudflare.com' || h === 'dash.cloudflare.com'
    || h.endsWith('.workers.cloudflare.com')) return true
  return false
}

function isIpLiteral(host: string): boolean {
  return isIpv4Literal(normalizeHost(host)) || isIpv6Literal(normalizeHost(host))
}

/** 所有目标（含重定向后的地址）都必须经过这里。 */
export function assertSafeUrl(raw: string): URL {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new ProxyError('INVALID_URL', '订阅地址无效')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new ProxyError('UNSAFE_URL', '仅支持 http / https 协议', 403)
  }
  if (url.username || url.password) {
    throw new ProxyError('UNSAFE_URL', '订阅地址不允许包含账号密码', 403)
  }
  const host = normalizeHost(url.hostname)
  if (isBlockedHostname(host)) {
    throw new ProxyError('UNSAFE_URL', '出于安全原因，该地址不允许访问', 403)
  }
  if (isIpLiteral(host) && isPrivateIp(host)) {
    throw new ProxyError('UNSAFE_URL', '目标地址属于内网或保留地址', 403)
  }
  if (url.port && !((url.protocol === 'http:' && url.port === '80') || (url.protocol === 'https:' && url.port === '443'))) {
    throw new ProxyError('UNSAFE_URL', '仅允许标准 80 / 443 端口', 403)
  }
  return url
}

/** Workers 无 DNS API，使用 Cloudflare DoH 校验域名解析结果，防止 DNS 指向内网。 */
async function resolveIps(host: string, policy: SecurityPolicy): Promise<string[]> {
  const cached = DNS_CACHE.get(host)
  if (cached && cached.expires > policy.now()) return cached.ips

  const ips: string[] = []
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), Math.min(policy.timeoutMs, 6000))
  try {
    for (const type of ['A', 'AAAA']) {
      const endpoint = `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(host)}&type=${type}`
      const response = await policy.fetchImpl(endpoint, {
        headers: { accept: 'application/dns-json' },
        signal: controller.signal,
      })
      if (!response.ok) throw new ProxyError('DNS_CHECK_FAILED', 'DNS 安全校验失败', 502)
      const data = await response.json() as { Answer?: { data?: string }[] }
      for (const answer of data.Answer || []) {
        if (answer.data) ips.push(answer.data.replace(/\.$/, ''))
      }
    }
  } catch (error) {
    if (error instanceof ProxyError) throw error
    throw new ProxyError('DNS_CHECK_FAILED', 'DNS 安全校验失败', 502)
  } finally {
    clearTimeout(timer)
  }

  DNS_CACHE.set(host, { ips, expires: policy.now() + 60_000 })
  return ips
}

async function validateDns(url: URL, policy: SecurityPolicy): Promise<void> {
  if (!policy.dnsCheck) return
  const host = normalizeHost(url.hostname)
  if (isIpLiteral(host)) {
    if (isPrivateIp(host)) throw new ProxyError('UNSAFE_URL', '目标地址属于内网或保留地址', 403)
    return
  }
  const ips = await resolveIps(host, policy)
  if (ips.some((ip) => isPrivateIp(ip))) {
    throw new ProxyError('UNSAFE_URL', '目标域名解析到内网地址', 403)
  }
}

export interface FetchResult {
  response: Response
  finalUrl: string
}

/** 手动处理重定向：每一跳都重新做 URL 与 DNS 校验。 */
export async function fetchWithPolicy(rawUrl: string, overrides: Partial<SecurityPolicy> = {}): Promise<FetchResult> {
  const policy: SecurityPolicy = { ...DEFAULT_POLICY, ...overrides }
  let current = assertSafeUrl(rawUrl)

  for (let hop = 0; hop <= policy.maxRedirects; hop += 1) {
    await validateDns(current, policy)
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), policy.timeoutMs)
    try {
      const response = await policy.fetchImpl(current.toString(), {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': 'FeedHub/1.0 (+https://feed.nastu.net)',
          Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*',
        },
      })

      if ([301, 302, 303, 307, 308].includes(response.status)) {
        const location = response.headers.get('location')
        if (!location) throw new ProxyError('TOO_MANY_REDIRECTS', '重定向响应缺少地址', 502)
        current = assertSafeUrl(new URL(location, current).toString())
        continue
      }
      return { response, finalUrl: current.toString() }
    } catch (error) {
      if (error instanceof ProxyError) throw error
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new ProxyError('TIMEOUT', '请求目标站点超时', 504)
      }
      throw new ProxyError('FETCH_FAILED', '无法连接目标站点', 502)
    } finally {
      clearTimeout(timer)
    }
  }

  throw new ProxyError('TOO_MANY_REDIRECTS', '重定向次数过多', 502)
}

/** 同时校验 Content-Length 与流式读取字节数，避免超大响应。 */
export async function readLimitedText(response: Response, maxBytes: number): Promise<string> {
  const declared = Number(response.headers.get('content-length') || '0')
  if (declared > maxBytes) throw new ProxyError('RESPONSE_TOO_LARGE', '订阅内容过大', 413)

  const reader = response.body?.getReader()
  if (!reader) return ''
  const chunks: Uint8Array[] = []
  let total = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    total += value.byteLength
    if (total > maxBytes) {
      await reader.cancel()
      throw new ProxyError('RESPONSE_TOO_LARGE', '订阅内容过大', 413)
    }
    chunks.push(value)
  }

  const head = new TextDecoder('latin1').decode(chunks[0]?.subarray(0, 200) || new Uint8Array())
  const declaredEncoding = /encoding=["']([^"']+)["']/i.exec(head)?.[1]
  let encoding = 'utf-8'
  if (declaredEncoding) {
    try {
      new TextDecoder(declaredEncoding)
      encoding = declaredEncoding
    } catch {
      encoding = 'utf-8'
    }
  }

  const buffer = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    buffer.set(chunk, offset)
    offset += chunk.byteLength
  }
  return new TextDecoder(encoding).decode(buffer)
}

/** 简易按 IP 限流（单 isolate 内有效；正式严格限流可换 KV / Durable Object）。 */
export function checkRateLimit(key: string, limit: number, now: () => number = Date.now): void {
  if (limit <= 0) return
  const time = now()
  if (RATE_BUCKETS.size > 5000) {
    for (const [id, bucket] of RATE_BUCKETS) {
      if (bucket.reset <= time) RATE_BUCKETS.delete(id)
    }
  }
  const bucket = RATE_BUCKETS.get(key)
  if (!bucket || bucket.reset <= time) {
    RATE_BUCKETS.set(key, { count: 1, reset: time + 60_000 })
    return
  }
  if (bucket.count >= limit) {
    throw new ProxyError('RATE_LIMITED', '请求过于频繁，请稍后再试', 429)
  }
  bucket.count += 1
}
