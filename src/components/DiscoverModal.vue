<script setup lang="ts">
import { computed, ref } from 'vue'
import { Check, Compass, Globe2, LoaderCircle, Plus, Search } from 'lucide-vue-next'
import ModalShell from './ModalShell.vue'
import { FEED_DIRECTORY } from '@/services/directory'
import { discoverFeeds } from '@/services/rssProxy'
import { useFeedStore } from '@/stores/feeds'
import { useCategoryStore } from '@/stores/categories'
import { useUiStore } from '@/stores/ui'
import type { FeedCandidate } from '@/types'

const feedStore = useFeedStore()
const categoryStore = useCategoryStore()
const ui = useUiStore()

const query = ref('')
const activeCategory = ref('all')
const siteUrl = ref('')
const candidates = ref<FeedCandidate[]>([])
const discovering = ref(false)
const error = ref('')
const busyUrl = ref('')

const categories = computed(() => [
  { id: 'all', name: '全部' },
  ...categoryStore.categories.filter((c) => FEED_DIRECTORY.some((f) => f.categoryId === c.id)),
])

const recommended = computed(() => FEED_DIRECTORY.filter((feed) => {
  if (activeCategory.value !== 'all' && feed.categoryId !== activeCategory.value) return false
  const q = query.value.trim().toLowerCase()
  return !q || `${feed.title} ${feed.description} ${feed.url}`.toLowerCase().includes(q)
}))

function isAdded(url: string): boolean {
  return feedStore.feeds.some((f) => f.url === url)
}

async function add(url: string, title: string, categoryId?: string): Promise<void> {
  if (busyUrl.value) return
  busyUrl.value = url
  error.value = ''
  try {
    const feed = await feedStore.add(url, { title, categoryId: categoryId || null })
    ui.toast(`已添加「${feed.title}」`, 'success')
  } catch (err) {
    error.value = err instanceof Error ? err.message : '添加失败'
  } finally {
    busyUrl.value = ''
  }
}

async function discover(): Promise<void> {
  if (discovering.value || !siteUrl.value.trim()) return
  discovering.value = true
  error.value = ''
  candidates.value = []
  try {
    candidates.value = await discoverFeeds(siteUrl.value.trim())
    if (!candidates.value.length) error.value = '未发现可用订阅'
  } catch (err) {
    error.value = err instanceof Error ? err.message : '发现失败'
  } finally {
    discovering.value = false
  }
}
</script>

<template>
  <ModalShell title="发现订阅" subtitle="从推荐目录挑选，或自动检测网站提供的订阅源" @close="ui.closeModal()">
    <div class="space-y-5">
      <div>
        <label class="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-ink-muted dark:text-[#a8adb6]" for="discover-site">
          <Globe2 class="h-3.5 w-3.5" />从网站自动发现
        </label>
        <div class="flex gap-2">
          <input
            id="discover-site"
            v-model="siteUrl"
            class="input"
            type="url"
            placeholder="https://example.com"
            autocomplete="off"
            autocapitalize="off"
            autocorrect="off"
            spellcheck="false"
            @keyup.enter="discover"
          />
          <button class="btn-primary shrink-0" :disabled="discovering || !siteUrl.trim()" @click="discover">
            <LoaderCircle v-if="discovering" class="h-4 w-4 animate-spin" />
            <Search v-else class="h-4 w-4" />检测
          </button>
        </div>
        <div v-if="candidates.length" class="mt-2 space-y-1.5">
          <div
            v-for="candidate in candidates"
            :key="candidate.url"
            class="flex items-center gap-2 rounded-lg border border-surface-border px-2.5 py-2 dark:border-white/10"
          >
            <div class="min-w-0 flex-1">
              <p class="truncate text-[13px] font-medium text-ink dark:text-[#e8eaed]">{{ candidate.title }}</p>
              <p class="truncate text-[11px] text-ink-faint">{{ candidate.url }}</p>
            </div>
            <button
              class="btn-outline shrink-0 px-2 py-1 text-xs"
              :disabled="isAdded(candidate.url) || !!busyUrl"
              @click="add(candidate.url, candidate.title)"
            >
              <Check v-if="isAdded(candidate.url)" class="h-3.5 w-3.5" />
              <Plus v-else class="h-3.5 w-3.5" />{{ isAdded(candidate.url) ? '已添加' : '添加' }}
            </button>
          </div>
        </div>
      </div>

      <div class="border-t border-surface-border pt-4 dark:border-white/10">
        <p class="mb-2 flex items-center gap-1.5 text-xs font-medium text-ink-muted dark:text-[#a8adb6]">
          <Compass class="h-3.5 w-3.5" />推荐目录
        </p>
        <input v-model="query" class="input mb-2" placeholder="搜索目录…" aria-label="搜索订阅目录" />
        <div class="mb-2 flex flex-wrap gap-1.5">
          <button
            v-for="category in categories"
            :key="category.id"
            class="rounded-full px-2.5 py-1 text-[11px] transition-colors"
            :class="activeCategory === category.id ? 'bg-brand-500 text-white' : 'bg-surface-muted text-ink-muted dark:bg-white/5 dark:text-[#a8adb6]'"
            @click="activeCategory = category.id"
          >{{ category.name }}</button>
        </div>
        <div class="max-h-[38vh] space-y-1.5 overflow-y-auto">
          <div
            v-for="feed in recommended"
            :key="feed.url"
            class="flex items-center gap-2 rounded-lg border border-surface-border px-2.5 py-2 dark:border-white/10"
          >
            <div class="min-w-0 flex-1">
              <p class="truncate text-[13px] font-medium text-ink dark:text-[#e8eaed]">
                {{ feed.title }}
                <span v-if="feed.sourceType !== 'rss'" class="ml-1 rounded bg-brand-500/10 px-1 text-[10px] text-brand-500">{{ feed.sourceType }}</span>
              </p>
              <p class="truncate text-[11px] text-ink-faint">{{ feed.description }} · {{ feed.url }}</p>
            </div>
            <button
              class="btn-outline shrink-0 px-2 py-1 text-xs"
              :disabled="isAdded(feed.url) || !!busyUrl"
              @click="add(feed.url, feed.title, feed.categoryId)"
            >
              <Check v-if="isAdded(feed.url)" class="h-3.5 w-3.5" />
              <Plus v-else class="h-3.5 w-3.5" />{{ isAdded(feed.url) ? '已添加' : '添加' }}
            </button>
          </div>
          <p v-if="!recommended.length" class="py-4 text-center text-xs text-ink-faint">没有匹配的订阅源</p>
        </div>
      </div>

      <p v-if="error" class="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600 dark:bg-red-500/10 dark:text-red-300">{{ error }}</p>
    </div>
  </ModalShell>
</template>
