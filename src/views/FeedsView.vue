<script setup lang="ts">
import { computed, onMounted } from 'vue'
import {
  Compass, Download, FileUp, LoaderCircle, Menu, Plus, RefreshCw, Settings2, Trash2,
} from 'lucide-vue-next'
import SidebarNav from '@/components/SidebarNav.vue'
import AddFeedModal from '@/components/AddFeedModal.vue'
import ImportOpmlModal from '@/components/ImportOpmlModal.vue'
import EditFeedModal from '@/components/EditFeedModal.vue'
import DiscoverModal from '@/components/DiscoverModal.vue'
import { useFeedStore } from '@/stores/feeds'
import { useArticleStore } from '@/stores/articles'
import { useCategoryStore } from '@/stores/categories'
import { useUiStore } from '@/stores/ui'
import { downloadOpml } from '@/services/opml'
import { formatDateTime } from '@/utils/date'
import type { Feed } from '@/types'

const feedStore = useFeedStore()
const articleStore = useArticleStore()
const categoryStore = useCategoryStore()
const ui = useUiStore()

const sorted = computed(() => [...feedStore.feeds].sort((a, b) => a.sortOrder - b.sortOrder))
const busyId = computed(() => feedStore.refreshing ? '*' : '')

onMounted(async () => {
  await Promise.all([categoryStore.load(), feedStore.load(), articleStore.load()])
})

async function refreshOne(feed: Feed): Promise<void> {
  try {
    await feedStore.refresh(feed.id)
    ui.toast(`已刷新「${feed.title}」`, 'success')
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '刷新失败', 'error')
  }
}

async function refreshAll(): Promise<void> {
  if (feedStore.refreshing) return
  ui.refreshProgress = { done: 0, total: feedStore.feeds.length, failed: 0, title: '' }
  try {
    const result = await feedStore.refreshAll({
      concurrency: 3,
      onProgress: (p) => {
        ui.refreshProgress = { done: p.done, total: p.total, failed: p.failed, title: p.title }
      },
    })
    ui.toast(`刷新完成：成功 ${result.success} 个，失败 ${result.failed} 个`, result.failed ? 'info' : 'success')
  } finally {
    ui.refreshProgress = null
  }
}

async function remove(feed: Feed): Promise<void> {
  if (!window.confirm(`删除「${feed.title}」及其所有缓存文章？此操作不可撤销。`)) return
  await feedStore.remove(feed.id)
  ui.toast('订阅已删除', 'success')
}
</script>

<template>
  <div class="flex h-[100dvh] flex-col overflow-hidden">
    <div class="flex min-h-0 flex-1">
      <div class="hidden w-64 shrink-0 border-r border-surface-border lg:block dark:border-white/10">
        <SidebarNav />
      </div>

      <main class="min-w-0 flex-1 overflow-y-auto bg-white dark:bg-[#111316]">
        <header class="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-surface-border bg-white/95 px-4 py-3 backdrop-blur dark:border-white/10 dark:bg-[#171a1f]/95">
          <button class="icon-btn lg:hidden" title="打开导航" @click="ui.sidebarOpen = true"><Menu class="h-5 w-5" /></button>
          <div class="min-w-0 flex-1">
            <h1 class="text-base font-semibold text-ink dark:text-white">我的订阅</h1>
            <p class="text-[11px] text-ink-faint">{{ feedStore.feeds.length }} 个订阅源 · 分类与阅读状态仅保存在本机</p>
          </div>
          <button class="icon-btn" title="刷新全部" :disabled="feedStore.refreshing" @click="refreshAll"><RefreshCw class="h-4 w-4" :class="feedStore.refreshing ? 'animate-spin' : ''" /></button>
          <button class="btn-outline" @click="ui.openModal('discover')"><Compass class="h-4 w-4" />发现</button>
          <button class="btn-outline" @click="ui.openModal('import-opml')"><FileUp class="h-4 w-4" />导入</button>
          <button class="btn-outline" @click="downloadOpml(feedStore.feeds, categoryStore.categories)"><Download class="h-4 w-4" />导出</button>
          <button class="btn-primary" @click="ui.openModal('add-feed')"><Plus class="h-4 w-4" />添加订阅</button>
        </header>

        <div v-if="ui.refreshProgress" class="border-b border-surface-border px-4 py-2 text-xs text-brand-500 dark:border-white/10">
          刷新中 {{ ui.refreshProgress.done }}/{{ ui.refreshProgress.total }} · {{ ui.refreshProgress.title }}
          <span v-if="ui.refreshProgress.failed" class="ml-2 text-red-500">失败 {{ ui.refreshProgress.failed }}</span>
        </div>

        <div class="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
          <article
            v-for="feed in sorted"
            :key="feed.id"
            class="rounded-xl border border-surface-border bg-white p-3.5 dark:border-white/10 dark:bg-[#171a1f]"
          >
            <div class="flex items-start gap-2">
              <div class="flex-1 min-w-0">
                <h2 class="truncate text-sm font-semibold text-ink dark:text-white">{{ feed.title }}</h2>
                <p class="mt-0.5 truncate text-[11px] text-ink-faint">{{ feed.url }}</p>
              </div>
              <button class="icon-btn" title="订阅设置" @click="ui.openModal('edit-feed', feed.id)"><Settings2 class="h-4 w-4" /></button>
            </div>
            <div class="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-ink-muted dark:text-[#a8adb6]">
              <span class="rounded-full bg-surface-muted px-2 py-0.5 dark:bg-white/5">{{ categoryStore.nameOf(feed.categoryId) }}</span>
              <span>{{ feed.sourceType.toUpperCase() }}</span>
              <span>{{ feedStore.unreadCount(feed.id) }} 未读</span>
            </div>
            <p class="mt-2 text-[11px] text-ink-faint">最近更新：{{ formatDateTime(feed.lastFetchedAt) }}</p>
            <p v-if="feed.lastError" class="mt-1 text-[11px] text-red-500">上次失败：{{ feed.lastError }}</p>
            <div class="mt-3 flex gap-2">
              <button class="btn-outline flex-1" :disabled="!!busyId" @click="refreshOne(feed)">
                <LoaderCircle v-if="busyId" class="h-3.5 w-3.5 animate-spin" />
                <RefreshCw v-else class="h-3.5 w-3.5" />刷新
              </button>
              <button class="btn-outline text-red-500" @click="remove(feed)"><Trash2 class="h-3.5 w-3.5" />删除</button>
            </div>
          </article>
        </div>

        <div v-if="!sorted.length && !feedStore.loading" class="mx-auto max-w-md px-4 py-20 text-center">
          <h2 class="text-lg font-semibold text-ink dark:text-white">还没有订阅</h2>
          <p class="mt-2 text-sm text-ink-muted dark:text-[#a8adb6]">添加第一个订阅源，或从网站自动发现 RSS / Atom / JSON Feed。</p>
          <div class="mt-5 flex justify-center gap-2">
            <button class="btn-primary" @click="ui.openModal('add-feed')"><Plus class="h-4 w-4" />添加订阅</button>
            <button class="btn-outline" @click="ui.openModal('discover')"><Compass class="h-4 w-4" />发现订阅</button>
          </div>
        </div>
      </main>
    </div>

    <Teleport to="body">
      <div v-if="ui.sidebarOpen" class="fixed inset-0 z-40 lg:hidden">
        <div class="absolute inset-0 bg-black/40" @click="ui.sidebarOpen = false" />
        <div class="absolute inset-y-0 left-0 w-[270px] max-w-[85vw] shadow-xl"><SidebarNav /></div>
      </div>
    </Teleport>

    <AddFeedModal v-if="ui.activeModal === 'add-feed'" />
    <ImportOpmlModal v-if="ui.activeModal === 'import-opml'" />
    <EditFeedModal v-if="ui.activeModal === 'edit-feed'" />
    <DiscoverModal v-if="ui.activeModal === 'discover'" />
  </div>
</template>
