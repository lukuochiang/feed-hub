import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/database/db'
import { DEFAULT_SETTINGS } from '@/database/defaults'
import {
  AiError, ask, callAi, clearAiCache, extractText, summarize, topics, translate,
  type ChatTurn,
} from '@/services/ai'
import type { Article, Settings } from '@/types'

const settings: Settings = {
  ...DEFAULT_SETTINGS,
  aiEnabled: true,
  aiEndpoint: 'http://localhost:11434/v1/chat/completions',
  aiModel: 'test-model',
  aiApiKey: 'secret-key',
}

const article: Article = {
  id: 'f1::a', feedId: 'f1', guid: 'a', title: '测试文章', link: 'https://example.com/a',
  description: '<p>摘要</p>', content: '<p>这是一段用于测试的文章正文。</p>', author: '',
  publishedAt: 100, fetchedAt: 100, isRead: false, isStarred: false, lastReadAt: null,
  imageUrl: '', enclosureUrl: '', sourceType: 'rss',
}

function aiResponse(text = 'AI 输出'): typeof fetch {
  return vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: text } }] }), {
    status: 200, headers: { 'content-type': 'application/json' },
  })) as unknown as typeof fetch
}

describe('AI 服务', () => {
  beforeEach(async () => {
    await db.delete()
    await db.open()
  })

  it('未启用或缺少端点时拒绝请求', async () => {
    await expect(callAi({ ...settings, aiEnabled: false }, 'sys', 'hi', undefined, aiResponse()))
      .rejects.toMatchObject({ code: 'DISABLED' })
    await expect(callAi({ ...settings, aiEndpoint: '' }, 'sys', 'hi', undefined, aiResponse()))
      .rejects.toMatchObject({ code: 'NO_ENDPOINT' })
  })

  it('按 Chat Completions 格式请求并携带本地密钥', async () => {
    const impl = aiResponse('你好') as unknown as ReturnType<typeof vi.fn>
    expect(await callAi(settings, '系统提示', '用户问题', undefined, impl as unknown as typeof fetch)).toBe('你好')
    const [url, init] = impl.mock.calls[0] as [string, RequestInit]
    expect(url).toBe(settings.aiEndpoint)
    expect(init.headers).toMatchObject({ 'content-type': 'application/json', authorization: 'Bearer secret-key' })
    const body = JSON.parse(String(init.body)) as { model: string; messages: { role: string; content: string }[] }
    expect(body.model).toBe('test-model')
    expect(body.messages.map((m) => m.role)).toEqual(['system', 'user'])
  })

  it('摘要与翻译写入本地缓存，重复调用不再请求服务', async () => {
    const impl = aiResponse('缓存内容') as unknown as ReturnType<typeof vi.fn>
    const first = await summarize(article, settings, impl as unknown as typeof fetch)
    const second = await summarize(article, settings, impl as unknown as typeof fetch)
    expect(first).toEqual({ value: '缓存内容', cached: false })
    expect(second).toEqual({ value: '缓存内容', cached: true })
    expect(impl).toHaveBeenCalledTimes(1)
    expect(await db.aiCache.count()).toBe(1)

    await translate(article, settings, 'English', impl as unknown as typeof fetch)
    expect(await db.aiCache.count()).toBe(2)
    expect(impl).toHaveBeenCalledTimes(2)
  })

  it('主题归纳与问答使用文章上下文，并可清除缓存', async () => {
    const impl = aiResponse('主题与回答') as unknown as ReturnType<typeof vi.fn>
    const summary = await topics([article], settings, impl as unknown as typeof fetch)
    expect(summary.value).toBe('主题与回答')

    const history: ChatTurn[] = [{ question: '上一个问题', answer: '上一个回答' }]
    const answer = await ask(article, '这篇文章讲了什么？', settings, history, impl as unknown as typeof fetch)
    expect(answer.value).toBe('主题与回答')
    const body = JSON.parse(String((impl.mock.calls[1] as [string, RequestInit])[1].body)) as { messages: { content: string }[] }
    expect(body.messages[1].content).toContain('上一个问题')
    expect(body.messages[1].content).toContain('这篇文章讲了什么')

    await clearAiCache()
    expect(await db.aiCache.count()).toBe(0)
  })

  it('本地正文提取去除标签，服务异常时返回结构化错误', async () => {
    expect(extractText(article)).toBe('这是一段用于测试的文章正文。')
    await expect(callAi(settings, '', '', undefined, vi.fn(async () => new Response('bad', { status: 500 })) as unknown as typeof fetch))
      .rejects.toBeInstanceOf(AiError)
    await expect(callAi(settings, '', '', undefined, vi.fn(async () => new Response(JSON.stringify({}), { status: 200 })) as unknown as typeof fetch))
      .rejects.toMatchObject({ code: 'EMPTY' })
  })
})
