import { describe, expect, it, vi } from 'vitest'
import {
  assertSafeUrl, checkRateLimit, fetchWithPolicy, isPrivateIpv4, isPrivateIpv6,
  readLimitedText, type SecurityPolicy,
} from '../src/security'

function dnsResponse(ips: string[]): Response {
  return new Response(JSON.stringify({ Answer: ips.map((data) => ({ data })) }), {
    status: 200,
    headers: { 'content-type': 'application/dns-json' },
  })
}

function policyWith(fetchImpl: SecurityPolicy['fetchImpl']): Partial<SecurityPolicy> {
  return { fetchImpl, dnsCheck: true }
}

describe('SSRF 地址校验', () => {
  it('拒绝非 HTTP 协议、内网 IPv4、IPv6、元数据地址与云内部域名', () => {
    const blocked = [
      'file:///etc/passwd',
      'http://127.0.0.1/',
      'http://10.1.2.3/feed',
      'http://169.254.169.254/latest/meta-data/',
      'http://192.168.1.1/',
      'http://100.100.100.200/latest/meta-data',
      'http://[::1]/',
      'http://localhost:80/',
      'http://foo.local/',
      'https://metadata.google.internal/computeMetadata/v1/',
      'https://my-worker.workers.dev/api',
      'https://user:pass@example.com/feed',
      'https://example.com:8443/feed',
    ]
    for (const url of blocked) {
      expect(() => assertSafeUrl(url), url).toThrow()
    }
    expect(isPrivateIpv4('8.8.8.8')).toBe(false)
    expect(isPrivateIpv4('172.16.0.1')).toBe(true)
    expect(isPrivateIpv4('192.0.2.1')).toBe(true)
    expect(isPrivateIpv6('fe80::1')).toBe(true)
    expect(isPrivateIpv6('2606:4700::1111')).toBe(false)
  })

  it('允许普通公网地址并校验 DNS 解析结果', async () => {
    expect(assertSafeUrl('https://example.com/feed.xml').hostname).toBe('example.com')

    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes('cloudflare-dns.com')) return dnsResponse(['192.168.10.20'])
      return new Response('<rss/>', { status: 200 })
    }) as unknown as SecurityPolicy['fetchImpl']

    await expect(fetchWithPolicy('https://private-dns.example/feed', policyWith(fetchImpl)))
      .rejects.toMatchObject({ code: 'UNSAFE_URL' })
  })

  it('重定向后重新验证：指向内网地址时被拦截', async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('cloudflare-dns.com')) return dnsResponse(['93.184.216.34'])
      if (url === 'https://redirect.example/feed') {
        return new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/latest/meta-data' } })
      }
      return new Response('<rss/>', { status: 200 })
    }) as unknown as SecurityPolicy['fetchImpl']

    await expect(fetchWithPolicy('https://redirect.example/feed', policyWith(fetchImpl)))
      .rejects.toMatchObject({ code: 'UNSAFE_URL' })
    expect(fetchImpl).toHaveBeenCalledTimes(3) // A + AAAA 两条 DoH 查询 + 首次请求
  })

  it('超过重定向上限时返回 TOO_MANY_REDIRECTS', async () => {
    const fetchImpl = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url.includes('cloudflare-dns.com')) return dnsResponse(['93.184.216.34'])
      return new Response(null, { status: 301, headers: { location: url } })
    }) as unknown as SecurityPolicy['fetchImpl']

    await expect(fetchWithPolicy('https://loop.example/feed', { ...policyWith(fetchImpl), maxRedirects: 2 }))
      .rejects.toMatchObject({ code: 'TOO_MANY_REDIRECTS' })
  })

  it('响应大小限制同时检查 Content-Length 与流式字节数', async () => {
    const withHeader = new Response('0123456789', { headers: { 'content-length': '10' } })
    await expect(readLimitedText(withHeader, 5)).rejects.toMatchObject({ code: 'RESPONSE_TOO_LARGE' })
    const streamed = new Response('0123456789')
    await expect(readLimitedText(streamed, 5)).rejects.toMatchObject({ code: 'RESPONSE_TOO_LARGE' })
    expect(await readLimitedText(new Response('<?xml version="1.0"?><rss/>'), 100)).toContain('<rss/>')
  })

  it('按 IP 限流，超过阈值后拒绝', () => {
    const now = () => 100_000
    expect(() => checkRateLimit('test-ip-a', 2, now)).not.toThrow()
    expect(() => checkRateLimit('test-ip-a', 2, now)).not.toThrow()
    expect(() => checkRateLimit('test-ip-a', 2, now)).toThrowError(/频繁/)
    expect(() => checkRateLimit('test-ip-a', 2, () => 200_000)).not.toThrow()
  })
})
