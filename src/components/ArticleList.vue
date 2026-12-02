<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { CheckCheck, Menu, RefreshCw, Search, X } from 'lucide-vue-next'
import ArticleCard from './ArticleCard.vue'
import EmptyState from './EmptyState.vue'
import type { Article, Feed } from '@/types'

const props = defineProps<{
  articles: Article[]
  feeds: Feed[]
  selectedId: string | null
  title: string
  refreshing: boolean
  loading: boolean
  hasFeeds: boolean
  filtered: boolean
  searchQuery: string
  searchHistory: string[]
  refreshProgress: { done: number; total: number; failed: number; title: string } | null
}>()

const emit = defineEmits<{
  select: [article: Article]
  refresh: []
  'mark-all-read': []
  'toggle-star': [id: string]
  'open-sidebar': []
  'clear-filter': []
  'update:search': [value: string]
  'clear-history': []
}>()

const feedMap = computed(() => new Map(props.feeds.map((f) => [f.id, f])))
const unread = computed(() => props.articles.filter((a) => !a.isRead).length)
const draft = ref(props.searchQuery)
const showHistory = ref(false)

watch(() => props.searchQuery, (value) => {
  if (value !== draft.value) draft.value = value
})

function applyHistory(query: string): void {
  draft.value = query
  showHistory.value = false
  emit('update:search', query)
}

function clearSearch(): void {
  draft.value = ''
  emit('update:search', '')
}
</script>

<template>
  <section class="flex h-full w-full min-w-0 flex-col bg-white dark:bg-[#171a1f] lg:w-[380px] lg:shrink-0 lg:border-r lg:border-surface-border dark:lg:border-white/10">
    <header class="flex shrink-0 items-center gap-1.5 border-b border-surface-border px-3 py-3 dark:border-white/10">
      <button class="icon-btn lg:hidden" title="打开导航" @click="emit('open-sidebar')"><Menu class="h-5 w-5" /></button>
      <div class="min-w-0 flex-1">
        <h2 class="truncate text-sm font-semibold text-ink dark:text-white">{{ props.title }}</h2>
        <p class="text-[11px] text-ink-faint">{{ props.loading ? '加载中…' : `${props.articles.length} 篇文章${unread ? ` · ${unread} 未读` : ''}` }}</p>
      </div>
      <button class="icon-btn" title="刷新订阅" :disabled="props.refreshing" @click="emit('refresh')">
        <RefreshCw class="h-4 w-4" :class="props.refreshing ? 'animate-spin' : ''" />
      </button>
      <button class="icon-btn" title="将本列表全部标为已读" :disabled="!unread" @click="emit('mark-all-read')">
        <CheckCheck class="h-4 w-4" />
      </button>
    </header>
    <div v-if="props.refreshProgress" class="shrink-0 border-b border-surface-border px-3 py-1.5 dark:border-white/10">
      <div class="flex items-center justify-between gap-2 text-[11px] text-brand-500">
        <span class="min-w-0 flex-1 truncate">刷新中 {{ props.refreshProgress.done }}/{{ props.refreshProgress.total }} · {{ props.refreshProgress.title }}</span>
        <span v-if="props.refreshProgress.failed" class="text-red-500">失败 {{ props.refreshProgress.failed }}</span>
      </div>
      <div class="mt-1 h-0.5 overflow-hidden rounded bg-brand-100 dark:bg-white/10">
        <div
          class="h-full rounded bg-brand-500 transition-all"
          :style="{ width: `${props.refreshProgress.total ? Math.round(props.refreshProgress.done / props.refreshProgress.total * 100) : 0}%` }"
        />
      </div>
    </div>
    <div class="shrink-0 border-b border-surface-border px-3 py-2 dark:border-white/10">
      <div class="flex items-center gap-1.5">
        <Search class="h-3.5 w-3.5 shrink-0 text-ink-faint" />
        <input
          v-model="draft"
          class="min-w-0 flex-1 bg-transparent text-xs text-ink outline-none placeholder:text-ink-faint dark:text-[#e8eaed]"
          placeholder="搜索标题、正文、作者…"
          aria-label="搜索文章"
          autocomplete="off"
          autocapitalize="off"
          autocorrect="off"
          spellcheck="false"
          @input="emit('update:search', draft)"
          @focus="showHistory = true"
          @blur="showHistory = false"
        />
        <button v-if="draft" class="icon-btn h-6 w-6" title="清除搜索" @click="clearSearch"><X class="h-3.5 w-3.5" /></button>
      </div>
      <div v-if="showHistory && !draft && props.searchHistory.length" class="flex flex-wrap gap-1 pt-1.5">
        <button
          v-for="term in props.searchHistory"
          :key="term"
          class="rounded-full bg-surface-muted px-2 py-0.5 text-[11px] text-ink-muted dark:bg-white/5 dark:text-[#a8adb6]"
          @mousedown.prevent="applyHistory(term)"
        >{{ term }}</button>
        <button class="text-[11px] text-ink-faint" @mousedown.prevent="emit('clear-history')">清除历史</button>
      </div>
    </div>
    <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain">
      <ArticleCard
        v-for="article in props.articles"
        :key="article.id"
        :article="article"
        :feed="feedMap.get(article.feedId)"
        :selected="article.id === props.selectedId"
        @open="emit('select', $event)"
        @toggle-star="emit('toggle-star', $event)"
      />
      <EmptyState
        v-if="!props.articles.length && !props.loading"
        :has-feeds="props.hasFeeds"
        :filtered="props.filtered"
        @clear-filter="emit('clear-filter')"
      />
    </div>
  </section>
</template>
