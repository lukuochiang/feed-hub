<script setup lang="ts">
import { computed, ref } from 'vue'
import { Copy, LoaderCircle, Send, Settings2, Sparkles, X } from 'lucide-vue-next'
import { extractText } from '@/services/ai'
import { useAiStore } from '@/stores/ai'
import { useSettingsStore } from '@/stores/settings'
import type { Article } from '@/types'

const props = defineProps<{ article: Article | null; articles: Article[] }>()
const emit = defineEmits<{ close: []; 'open-settings': [] }>()

type Tab = 'summary' | 'translate' | 'extract' | 'topics' | 'qa'
const tabs: { id: Tab; label: string }[] = [
  { id: 'summary', label: '摘要' },
  { id: 'translate', label: '翻译' },
  { id: 'extract', label: '提取正文' },
  { id: 'topics', label: '主题归纳' },
  { id: 'qa', label: '问答' },
]

const ai = useAiStore()
const settingsStore = useSettingsStore()
const tab = ref<Tab>('summary')
const question = ref('')
const copied = ref(false)

const extracted = computed(() => (props.article ? extractText(props.article) : ''))
const needsArticle = computed(() => tab.value !== 'topics')
const canRun = computed(() => settingsStore.settings.aiEnabled && !!settingsStore.settings.aiEndpoint.trim()
  && (!needsArticle.value || !!props.article))

function switchTab(next: Tab): void {
  tab.value = next
  question.value = ''
  copied.value = false
  ai.reset()
}

async function run(): Promise<void> {
  if (!props.article) return
  if (tab.value === 'summary') await ai.summarizeArticle(props.article)
  else if (tab.value === 'translate') await ai.translateArticle(props.article)
}

async function send(): Promise<void> {
  if (!props.article || !question.value.trim()) return
  const text = question.value.trim()
  question.value = ''
  await ai.askArticle(props.article, text)
}

async function copy(): Promise<void> {
  if (!extracted.value || !navigator.clipboard) return
  try {
    await navigator.clipboard.writeText(extracted.value)
    copied.value = true
    setTimeout(() => { copied.value = false }, 1500)
  } catch {
    copied.value = false
  }
}
</script>

<template>
  <div class="fixed inset-0 z-50 flex justify-end bg-black/40" @click.self="emit('close')">
    <section class="flex h-full w-full max-w-[480px] flex-col bg-white shadow-xl dark:bg-[#171a1f]">
      <header class="flex shrink-0 items-center gap-2 border-b border-surface-border px-4 py-3 dark:border-white/10">
        <Sparkles class="h-4 w-4 text-brand-500" />
        <h2 class="flex-1 text-sm font-semibold text-ink dark:text-white">AI 阅读助手</h2>
        <button class="icon-btn" title="关闭" @click="emit('close')"><X class="h-4 w-4" /></button>
      </header>

      <div class="shrink-0 border-b border-surface-border px-4 py-2 dark:border-white/10">
        <p class="text-[11px] leading-5 text-ink-faint">
          默认关闭。启用后仅在点击生成时，把当前文章文本发送到你配置的 AI 端点；密钥只保存在本机浏览器。
        </p>
        <button
          v-if="!settingsStore.settings.aiEnabled"
          class="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-brand-500 hover:text-brand-600"
          @click="emit('open-settings')"
        ><Settings2 class="h-3.5 w-3.5" />前往设置启用</button>
      </div>

      <div class="flex shrink-0 gap-1 overflow-x-auto border-b border-surface-border px-2 py-2 dark:border-white/10">
        <button
          v-for="item in tabs"
          :key="item.id"
          class="shrink-0 rounded-full px-2.5 py-1 text-xs transition-colors"
          :class="tab === item.id ? 'bg-brand-500 text-white' : 'bg-surface-muted text-ink-muted dark:bg-white/5 dark:text-[#a8adb6]'"
          @click="switchTab(item.id)"
        >{{ item.label }}</button>
      </div>

      <div class="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        <template v-if="tab === 'extract'">
          <div class="flex items-center justify-between gap-2">
            <p class="text-xs text-ink-muted dark:text-[#a8adb6]">从订阅正文本地提取的纯文本，不调用任何服务。</p>
            <button class="btn-outline px-2 py-1 text-xs" :disabled="!extracted" @click="copy">
              <Copy class="h-3.5 w-3.5" />{{ copied ? '已复制' : '复制' }}
            </button>
          </div>
          <pre class="whitespace-pre-wrap rounded-lg bg-surface-muted p-3 text-[13px] leading-6 text-ink dark:bg-white/5 dark:text-[#d7dae0]">{{ extracted || '当前文章没有可提取的内容。' }}</pre>
        </template>

        <template v-else-if="tab === 'qa'">
          <div v-if="ai.turns.length" class="space-y-2">
            <div v-for="(turn, index) in ai.turns" :key="index" class="space-y-1">
              <p class="rounded-lg bg-brand-500/10 px-3 py-2 text-xs font-medium text-brand-700 dark:text-brand-100">问：{{ turn.question }}</p>
              <p class="whitespace-pre-wrap rounded-lg bg-surface-muted px-3 py-2 text-[13px] leading-6 text-ink dark:bg-white/5 dark:text-[#d7dae0]">{{ turn.answer }}</p>
            </div>
          </div>
          <p v-else class="text-xs text-ink-faint">针对当前文章提问，回答只依据文章内容。</p>
          <div class="flex gap-2 pt-1">
            <input v-model="question" class="input" placeholder="输入问题…" aria-label="向 AI 提问" @keyup.enter="send" />
            <button class="btn-primary shrink-0" :disabled="!canRun || ai.busy || !question.trim()" @click="send">
              <LoaderCircle v-if="ai.busy" class="h-4 w-4 animate-spin" />
              <Send v-else class="h-4 w-4" />发送
            </button>
          </div>
        </template>

        <template v-else>
          <div v-if="tab === 'topics'" class="text-xs text-ink-muted dark:text-[#a8adb6]">
            归纳当前列表前 20 篇文章标题的主题。
          </div>
          <div v-else-if="!props.article" class="text-xs text-ink-faint">请先打开一篇文章。</div>
          <button class="btn-primary" :disabled="!canRun || ai.busy" @click="tab === 'topics' ? ai.summarizeTopics(props.articles) : run()">
            <LoaderCircle v-if="ai.busy" class="h-4 w-4 animate-spin" />
            <Sparkles v-else class="h-4 w-4" />
            {{ ai.busy ? '生成中…' : tab === 'summary' ? '生成摘要' : tab === 'translate' ? `翻译为${settingsStore.settings.aiLanguage}` : '归纳主题' }}
          </button>
          <div v-if="ai.result" class="rounded-lg border border-surface-border p-3 dark:border-white/10">
            <p v-if="ai.result.cached" class="mb-2 text-[11px] text-brand-500">来自本地缓存</p>
            <p class="whitespace-pre-wrap text-[13px] leading-6 text-ink dark:text-[#d7dae0]">{{ ai.result.value }}</p>
          </div>
        </template>

        <p v-if="ai.error" class="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600 dark:bg-red-500/10 dark:text-red-300">{{ ai.error }}</p>
      </div>
    </section>
  </div>
</template>
