<script setup lang="ts">
import { computed } from 'vue'
import {
  ArrowLeft, ArrowLeftCircle, ArrowRightCircle, ExternalLink, MailOpen, Sparkles, Star,
} from 'lucide-vue-next'
import type { Article, Feed } from '@/types'
import { formatDateTime } from '@/utils/date'
import { sanitizeHtml } from '@/utils/sanitize'
import { safeExternalUrl } from '@/utils/url'

const props = defineProps<{
  article: Article | null
  feed?: Feed
  position: { index: number; total: number }
  isMobile: boolean
}>()

const emit = defineEmits<{
  close: []
  'toggle-star': [id: string]
  'mark-unread': [id: string]
  'open-ai': []
  prev: []
  next: []
}>()

const body = computed(() => sanitizeHtml(props.article?.content || props.article?.description || ''))
const summaryOnly = computed(() => {
  const article = props.article
  if (!article) return false
  return !article.content || article.content === article.description
})
const originalUrl = computed(() => safeExternalUrl(props.article?.link || '') || '')
</script>

<template>
  <section class="flex h-full w-full min-w-0 flex-1 flex-col bg-white dark:bg-[#14171c]">
    <template v-if="!props.article">
      <div class="flex h-full flex-col items-center justify-center gap-3 px-8 text-center">
        <div class="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-muted text-ink-faint dark:bg-white/5">
          <MailOpen class="h-6 w-6" />
        </div>
        <p class="text-sm font-medium text-ink-muted dark:text-[#a8adb6]">选择一篇文章开始阅读</p>
        <p class="text-xs text-ink-faint">文章会在这里以干净的排版呈现。</p>
      </div>
    </template>

    <template v-else>
      <header class="shrink-0 border-b border-surface-border px-5 py-4 sm:px-8 dark:border-white/10">
        <div class="mb-3 flex items-center justify-between gap-2">
          <button v-if="props.isMobile" class="icon-btn -ml-2" title="返回列表" @click="emit('close')"><ArrowLeft class="h-5 w-5" /></button>
          <div class="flex flex-1 items-center justify-end gap-0.5">
            <button class="icon-btn" title="AI 助手" @click="emit('open-ai')"><Sparkles class="h-4 w-4" /></button>
            <button class="icon-btn" :title="props.article.isStarred ? '取消收藏' : '收藏'" @click="emit('toggle-star', props.article.id)">
              <Star class="h-4 w-4" :class="props.article.isStarred ? 'text-amber-500' : ''" :fill="props.article.isStarred ? 'currentColor' : 'none'" />
            </button>
            <button v-if="props.article.isRead" class="icon-btn" title="标为未读" @click="emit('mark-unread', props.article.id)"><MailOpen class="h-4 w-4" /></button>
            <span class="mx-1 h-4 w-px bg-surface-border dark:bg-white/10" />
            <button class="icon-btn" title="上一篇" :disabled="props.position.index <= 0" @click="emit('prev')"><ArrowLeftCircle class="h-4 w-4" /></button>
            <span class="text-[11px] tabular-nums text-ink-faint">{{ props.position.index + 1 }}/{{ props.position.total }}</span>
            <button class="icon-btn" title="下一篇" :disabled="props.position.index >= props.position.total - 1" @click="emit('next')"><ArrowRightCircle class="h-4 w-4" /></button>
          </div>
        </div>

        <h1 class="text-xl font-semibold leading-8 tracking-tight text-ink dark:text-white sm:text-2xl">{{ props.article.title }}</h1>
        <div class="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-muted dark:text-[#9aa1ac]">
          <span>{{ props.feed?.title || '未知来源' }}</span>
          <span v-if="props.article.author">· {{ props.article.author }}</span>
          <span>· {{ formatDateTime(props.article.publishedAt || props.article.fetchedAt) }}</span>
        </div>
        <a
          v-if="originalUrl"
          :href="originalUrl"
          target="_blank"
          rel="noopener noreferrer nofollow"
          class="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-brand-500 hover:text-brand-600"
        >打开原文 <ExternalLink class="h-3.5 w-3.5" /></a>
      </header>

      <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-6 sm:px-8">
        <div v-if="summaryOnly" class="mb-5 rounded-lg border border-brand-500/20 bg-brand-50/60 px-3 py-2 text-xs text-brand-700 dark:bg-brand-500/10 dark:text-brand-100">
          该订阅源未提供完整正文，以下为订阅中的摘要内容。
        </div>
        <img v-if="props.article.imageUrl && !body.includes('<img')" :src="props.article.imageUrl" :alt="props.article.title" loading="lazy" referrerpolicy="no-referrer" class="mb-5 max-h-72 w-full rounded-xl object-cover" />
        <div class="prose-feed" v-html="body" />
        <p v-if="!body" class="text-sm text-ink-muted dark:text-[#9aa1ac]">这篇文章没有可展示的内容。</p>
      </div>
    </template>
  </section>
</template>
