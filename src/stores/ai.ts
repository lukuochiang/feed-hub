import { defineStore } from 'pinia'
import { ref } from 'vue'
import {
  ask, summarize, topics, translate, type AiResult, type ChatTurn,
} from '@/services/ai'
import { useSettingsStore } from './settings'
import type { Article } from '@/types'

export const useAiStore = defineStore('ai', () => {
  const busy = ref(false)
  const error = ref('')
  const result = ref<AiResult | null>(null)
  const turns = ref<ChatTurn[]>([])

  async function run(task: () => Promise<AiResult>): Promise<AiResult | null> {
    if (busy.value) return null
    busy.value = true
    error.value = ''
    try {
      result.value = await task()
      return result.value
    } catch (err) {
      error.value = err instanceof Error ? err.message : 'AI 请求失败'
      return null
    } finally {
      busy.value = false
    }
  }

  function reset(): void {
    result.value = null
    error.value = ''
    turns.value = []
  }

  const settings = () => useSettingsStore().settings

  function summarizeArticle(article: Article): Promise<AiResult | null> {
    return run(() => summarize(article, settings()))
  }

  function translateArticle(article: Article, language?: string): Promise<AiResult | null> {
    return run(() => translate(article, settings(), language))
  }

  function summarizeTopics(articles: Article[]): Promise<AiResult | null> {
    return run(() => topics(articles, settings()))
  }

  async function askArticle(article: Article, question: string): Promise<AiResult | null> {
    const answer = await run(() => ask(article, question, settings(), turns.value))
    if (answer) turns.value.push({ question, answer: answer.value })
    return answer
  }

  return { busy, error, result, turns, reset, summarizeArticle, translateArticle, summarizeTopics, askArticle }
})
