<script setup lang="ts">
import { computed, onMounted, onUnmounted, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useFeedStore } from '@/stores/feeds'
import { useArticleStore } from '@/stores/articles'
import { useCategoryStore } from '@/stores/categories'
import { useSettingsStore } from '@/stores/settings'
import { useUiStore } from '@/stores/ui'
import { useAiStore } from '@/stores/ai'
import { useMediaQuery } from '@/composables/useMediaQuery'
import { selectArticles } from '@/utils/articles'
import { searchArticles } from '@/utils/search'
import SidebarNav from '@/components/SidebarNav.vue'
import ArticleList from '@/components/ArticleList.vue'
import ArticleReader from '@/components/ArticleReader.vue'
import AddFeedModal from '@/components/AddFeedModal.vue'
import ImportOpmlModal from '@/components/ImportOpmlModal.vue'
import SettingsModal from '@/components/SettingsModal.vue'
import EditFeedModal from '@/components/EditFeedModal.vue'
import DiscoverModal from '@/components/DiscoverModal.vue'
import AiPanel from '@/components/AiPanel.vue'
import type { Article, ViewMode } from '@/types'
import type { ArticleFilter } from '@/utils/articles'

const route = useRoute()
const router = useRouter()
const feedStore = useFeedStore()
const articleStore = useArticleStore()
const categoryStore = useCategoryStore()
const settingsStore = useSettingsStore()
const ui = useUiStore()
const ai = useAiStore()
const isMobile = useMediaQuery('(max-width: 1023px)')

const filter = computed<ArticleFilter>(() => ({
  view: (route.meta.view as ViewMode) || 'all',
  feedId: route.name === 'feed' ? String(route.params.id) : null,
  categoryId: route.name === 'category' ? String(route.params.id) : null,
  sortOrder: settingsStore.settings.articleSortOrder,
  feeds: feedStore.feeds,
  excludeKeywords: settingsStore.settings.excludeKeywords.split(',').map((k) => k.trim()),
}))

const searchQuery = computed(() => String(route.query.q || ''))
const visibleArticles = computed(() => searchArticles(
  selectArticles(articleStore.articles, filter.value),
  feedStore.feeds,
  searchQuery.value,
))
const selectedArticle = computed(() => articleStore.articles.find((a) => a.id === route.query.article) || null)
const position = computed(() => ({
  index: visibleArticles.value.findIndex((a) => a.id === selectedArticle.value?.id),
  total: visibleArticles.value.length,
}))

const viewTitle = computed(() => {
  if (searchQuery.value) return `搜索「${searchQuery.value}」`
  if (route.name === 'feed') return feedStore.byId.get(String(route.params.id))?.title || '订阅文章'
  if (route.name === 'category') return categoryStore.nameOf(String(route.params.id))
  const names: Record<ViewMode, string> = {
    all: '全部文章', unread: '未读文章', read: '已读文章', starred: '已收藏', recent: '最近阅读',
  }
  return names[(route.meta.view as ViewMode) || 'all']
})

const isFiltered = computed(() => filter.value.view !== 'all' || !!filter.value.feedId || !!filter.value.categoryId || !!searchQuery.value)
let refreshTimer: ReturnType<typeof setInterval> | null = null
let searchTimer: ReturnType<typeof setTimeout> | null = null

async function updateSearch(value: string): Promise<void> {
  const query = { ...route.query }
  if (value.trim()) query.q = value.trim()
  else delete query.q
  await router.replace({ query })
  if (searchTimer) clearTimeout(searchTimer)
  if (value.trim()) searchTimer = setTimeout(() => void settingsStore.rememberSearch(value), 800)
}

function setupAutoRefresh(): void {
  if (refreshTimer) clearInterval(refreshTimer)
  refreshTimer = null
  const minutes = settingsStore.settings.refreshInterval
  if (minutes > 0) {
    refreshTimer = setInterval(() => void feedStore.refreshAll(), minutes * 60_000)
  }
}

async function selectArticle(article: Article): Promise<void> {
  ui.readerOpen = true
  await router.replace({ query: { ...route.query, article: article.id } })
  if (!article.isRead) await articleStore.markRead([article.id], true)
}

async function closeReader(): Promise<void> {
  ui.readerOpen = false
  const query = { ...route.query }
  delete query.article
  await router.replace({ query })
}

function step(delta: number): void {
  const next = visibleArticles.value[position.value.index + delta]
  if (next) void selectArticle(next)
}

async function markAllRead(): Promise<void> {
  const ids = visibleArticles.value.filter((a) => !a.isRead).map((a) => a.id)
  await articleStore.markRead(ids, true)
  ui.toast(`已将 ${ids.length} 篇文章标为已读`, 'success')
}

async function refresh(): Promise<void> {
  if (feedStore.refreshing) return
  ui.refreshProgress = { done: 0, total: feedStore.feeds.length, failed: 0, title: '' }
  try {
    const result = await feedStore.refreshAll({
      concurrency: 3,
      onProgress: (progress) => {
        ui.refreshProgress = {
          done: progress.done, total: progress.total, failed: progress.failed, title: progress.title,
        }
      },
    })
    ui.toast(`刷新完成：成功 ${result.success} 个，失败 ${result.failed} 个`, result.failed ? 'info' : 'success')
  } finally {
    ui.refreshProgress = null
  }
}

function clearFilter(): void {
  void router.push({ path: '/', query: {} })
}

function openAi(): void {
  ai.reset()
  ui.aiOpen = true
}

function openAiSettings(): void {
  ui.aiOpen = false
  ui.openModal('settings')
}

onMounted(async () => {
  await Promise.all([categoryStore.load(), feedStore.load(), articleStore.load()])
  setupAutoRefresh()
  if (route.name === 'settings') ui.openModal('settings')
  if (route.name === 'all' && settingsStore.settings.defaultView !== 'all') {
    const view = settingsStore.settings.defaultView
    await router.replace(view === 'starred' ? '/favorites' : `/${view}`)
  }
})

watch(() => route.name, (name) => {
  if (name === 'settings') ui.openModal('settings')
  else if (ui.activeModal === 'settings') ui.closeModal()
})
watch(() => settingsStore.settings.refreshInterval, setupAutoRefresh)
onUnmounted(() => {
  if (refreshTimer) clearInterval(refreshTimer)
})
</script>

<template>
  <div class="flex h-[100dvh] flex-col overflow-hidden">
    <div class="flex min-h-0 flex-1">
      <div class="hidden w-64 shrink-0 border-r border-surface-border lg:block dark:border-white/10">
        <SidebarNav />
      </div>

      <div
        class="min-w-0 flex-1 lg:w-[380px] lg:flex-none"
        :class="isMobile && ui.readerOpen ? 'hidden' : 'block'"
      >
        <ArticleList
          :articles="visibleArticles"
          :feeds="feedStore.feeds"
          :selected-id="selectedArticle?.id || null"
          :title="viewTitle"
          :refreshing="feedStore.refreshing"
          :loading="articleStore.loading || feedStore.loading"
          :has-feeds="feedStore.feeds.length > 0"
          :filtered="isFiltered"
          :search-query="searchQuery"
          :search-history="settingsStore.settings.searchHistory"
          :refresh-progress="ui.refreshProgress"
          @update:search="updateSearch"
          @clear-history="settingsStore.clearSearchHistory"
          @select="selectArticle"
          @refresh="refresh"
          @mark-all-read="markAllRead"
          @toggle-star="articleStore.toggleStar"
          @open-sidebar="ui.sidebarOpen = true"
          @clear-filter="clearFilter"
        />
      </div>

      <div class="min-w-0 flex-1" :class="isMobile && !ui.readerOpen ? 'hidden' : 'block'">
        <ArticleReader
          :article="selectedArticle"
          :feed="selectedArticle ? feedStore.byId.get(selectedArticle.feedId) : undefined"
          :position="position"
          :is-mobile="isMobile"
          @close="closeReader"
          @toggle-star="articleStore.toggleStar"
          @mark-unread="articleStore.markRead([$event], false)"
          @open-ai="openAi"
          @prev="step(-1)"
          @next="step(1)"
        />
      </div>
    </div>

    <Teleport to="body">
      <div v-if="ui.sidebarOpen" class="fixed inset-0 z-40 lg:hidden">
        <div class="absolute inset-0 bg-black/40" @click="ui.sidebarOpen = false" />
        <div class="absolute inset-y-0 left-0 w-[270px] max-w-[85vw] shadow-xl">
          <SidebarNav />
        </div>
      </div>
    </Teleport>

    <AddFeedModal v-if="ui.activeModal === 'add-feed'" />
    <ImportOpmlModal v-if="ui.activeModal === 'import-opml'" />
    <SettingsModal v-if="ui.activeModal === 'settings'" />
    <EditFeedModal v-if="ui.activeModal === 'edit-feed'" />
    <DiscoverModal v-if="ui.activeModal === 'discover'" />
    <AiPanel
      v-if="ui.aiOpen"
      :article="selectedArticle"
      :articles="visibleArticles"
      @close="ui.aiOpen = false"
      @open-settings="openAiSettings"
    />
  </div>
</template>
