import { db } from '@/database/db'
import { htmlToText } from '@/utils/sanitize'
import type { Article, Settings } from '@/types'

export type AiResult = { value: string; cached: boolean }

export class AiError extends Error {
  code: string
  constructor(code: string, message: string) {
    super(message)
    this.name = 'AiError'
    this.code = code
  }
}

type FetchImpl = typeof globalThis.fetch

/** 本地从订阅正文提取纯文本，作为发送给用户自有 AI 端点的唯一内容。 */
export function extractText(article: Article, limit = 8000): string {
  return htmlToText(article.content || article.description, limit)
}

function hash(text: string): string {
  let value = 2166136261
  for (let i = 0; i < text.length; i += 1) {
    value = Math.imul(value ^ text.charCodeAt(i), 16777619)
  }
  return (value >>> 0).toString(36)
}

function cacheId(kind: string, articleId: string, payload: string, model: string): string {
  return `${kind}:${articleId}:${hash(`${kind}|${payload}|${model}`)}`
}

async function readCache(id: string): Promise<string | null> {
  const entry = await db.aiCache.get(id)
  return entry?.value ?? null
}

async function writeCache(id: string, articleId: string, kind: string, value: string): Promise<void> {
  await db.aiCache.put({ id, articleId, kind, value, createdAt: Date.now() })
}

/** 兼容 OpenAI Chat Completions 的任意端点（含本地 Ollama）。密钥只从本地设置读取。 */
export async function callAi(
  settings: Settings,
  system: string,
  prompt: string,
  signal?: AbortSignal,
  fetchImpl: FetchImpl = fetch,
): Promise<string> {
  if (!settings.aiEnabled) throw new AiError('DISABLED', '请先在设置中启用 AI 助手')
  if (!settings.aiEndpoint.trim()) throw new AiError('NO_ENDPOINT', '请先配置 AI 服务地址（兼容 Chat Completions）')

  let response: Response
  try {
    response = await fetchImpl(settings.aiEndpoint.trim(), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(settings.aiApiKey.trim() ? { authorization: `Bearer ${settings.aiApiKey.trim()}` } : {}),
      },
      body: JSON.stringify({
        model: settings.aiModel.trim() || 'gpt-4o-mini',
        messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }],
        temperature: 0.2,
        stream: false,
      }),
      signal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw new AiError('TIMEOUT', 'AI 请求已取消')
    throw new AiError('NETWORK', '无法连接 AI 服务，请检查地址与网络')
  }

  if (!response.ok) throw new AiError('UPSTREAM', `AI 服务返回 HTTP ${response.status}`)
  const data = await response.json().catch(() => null) as { choices?: { message?: { content?: unknown } }[] } | null
  const content = data?.choices?.[0]?.message?.content
  if (typeof content !== 'string' || !content.trim()) throw new AiError('EMPTY', 'AI 服务未返回可用内容')
  return content.trim()
}

async function runCached(
  settings: Settings,
  kind: string,
  articleId: string,
  payload: string,
  system: string,
  prompt: string,
  fetchImpl?: FetchImpl,
  signal?: AbortSignal,
): Promise<AiResult> {
  const id = cacheId(kind, articleId, payload, settings.aiModel)
  const hit = await readCache(id)
  if (hit !== null) return { value: hit, cached: true }
  const value = await callAi(settings, system, prompt, signal, fetchImpl)
  await writeCache(id, articleId, kind, value)
  return { value, cached: false }
}

export function summarize(article: Article, settings: Settings, fetchImpl?: FetchImpl, signal?: AbortSignal): Promise<AiResult> {
  const text = extractText(article)
  if (!text) return Promise.reject(new AiError('NO_CONTENT', '文章没有可分析的正文'))
  return runCached(
    settings, 'summary', article.id, text,
    '你是信息阅读助手。用简洁中文输出摘要，不添加原文没有的事实。',
    `请用 3 到 5 句话概括下面这篇文章。\n\n标题：${article.title}\n正文：${text}`,
    fetchImpl, signal,
  )
}

export function translate(
  article: Article,
  settings: Settings,
  language = settings.aiLanguage,
  fetchImpl?: FetchImpl,
  signal?: AbortSignal,
): Promise<AiResult> {
  const text = extractText(article)
  if (!text) return Promise.reject(new AiError('NO_CONTENT', '文章没有可翻译的正文'))
  return runCached(
    settings, `translate:${language}`, article.id, text,
    `你是翻译助手。把用户提供的文本完整翻译成${language}，只输出译文。`,
    `标题：${article.title}\n正文：${text}`,
    fetchImpl, signal,
  )
}

export function topics(articles: Article[], settings: Settings, fetchImpl?: FetchImpl, signal?: AbortSignal): Promise<AiResult> {
  const digest = articles.slice(0, 20).map((a, i) => `${i + 1}. ${a.title}`).join('\n')
  if (!digest) return Promise.reject(new AiError('NO_CONTENT', '当前列表没有文章'))
  return runCached(
    settings, 'topics', 'current-list', digest,
    '你是信息流分析助手。只输出 3 到 6 个主题，每行一个，格式为「主题：简要说明」，使用中文。',
    `以下是当前信息流的文章标题，请归纳主题。\n\n${digest}`,
    fetchImpl, signal,
  )
}

export interface ChatTurn {
  question: string
  answer: string
}

export function ask(
  article: Article,
  question: string,
  settings: Settings,
  history: ChatTurn[] = [],
  fetchImpl?: FetchImpl,
  signal?: AbortSignal,
): Promise<AiResult> {
  const text = extractText(article, 6000)
  if (!text) return Promise.reject(new AiError('NO_CONTENT', '文章没有可供提问的正文'))
  if (!question.trim()) return Promise.reject(new AiError('EMPTY_QUESTION', '请输入问题'))
  const historyText = history.map((turn) => `问：${turn.question}\n答：${turn.answer}`).join('\n\n')
  return runCached(
    settings, 'qa', article.id, `${text}|${question}|${historyText}`,
    '你是文章问答助手。只根据提供的文章内容回答；文章没有的信息请明确说明。使用中文。',
    `文章标题：${article.title}\n正文：${text}\n\n历史对话：\n${historyText}\n\n问题：${question}`,
    fetchImpl, signal,
  )
}

export async function clearAiCache(articleId?: string): Promise<void> {
  if (articleId) await db.aiCache.where('articleId').equals(articleId).delete()
  else await db.aiCache.clear()
}
