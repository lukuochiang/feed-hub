<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  ArrowDown, ArrowUp, CheckCheck, ChevronDown, ChevronRight, Clock3, Compass,
  Download, FileUp, Inbox, ListChecks, Plus, Rss, Search, Settings, Settings2,
  Star, Trash2, X,
} from 'lucide-vue-next'
import { useFeedStore } from '@/stores/feeds'
import { useArticleStore } from '@/stores/articles'
import { useCategoryStore } from '@/stores/categories'
import { useSettingsStore } from '@/stores/settings'
import { useUiStore } from '@/stores/ui'
import { downloadOpml } from '@/services/opml'
import { unreadCount } from '@/utils/articles'

const route = useRoute()
const router = useRouter()
const feedStore = useFeedStore()
const articleStore = useArticleStore()
const categoryStore = useCategoryStore()
const settingsStore = useSettingsStore()
const ui = useUiStore()

const search = ref('')
const collapsed = ref<string[]>([])
const manageMode = ref(false)
const selected = ref<string[]>([])
const batchCategory = ref('')

const totalUnread = computed(() => unreadCount(articleStore.articles))
const starredCount = computed(() => articleStore.articles.filter((a) => a.isStarred).length)
const recentCount = computed(() => articleStore.articles.filter((a) => a.lastReadAt).length)
const readCount = computed(() => articleStore.articles.filter((a) => a.isRead).length)
const manualSort = computed(() => settingsStore.settings.feedSortOrder === 'manual')

const navItems = computed(() => [
  { name: 'all', label: '全部文章', icon: Inbox, to: '/', count: articleStore.articles.length },
  { name: 'unread', label: '未读文章', icon: Rss, to: '/unread', count: totalUnread.value },
  { name: 'read', label: '已读文章', icon: CheckCheck, to: '/read', count: readCount.value },
  { name: 'starred', label: '已收藏', icon: Star, to: '/starred', count: starredCount.value },
  { name: 'recent', label: '最近阅读', icon: Clock3, to: '/recent', count: recentCount.value },
])

function active(name: string): boolean {
  return route.name === name || (name === 'all' && !['unread', 'read', 'starred', 'recent', 'feed', 'category'].includes(String(route.name)))
}

function go(path: string): void {
  void router.push(path)
  ui.sidebarOpen = false
}

function feedsOf(categoryId: string | null) {
  const query = search.value.trim().toLowerCase()
  let list = feedStore.feeds.filter((f) => (f.categoryId || null) === categoryId)
  if (query) list = list.filter((f) => f.title.toLowerCase().includes(query) || f.url.toLowerCase().includes(query))
  if (settingsStore.settings.feedSortOrder === 'name') {
    return [...list].sort((a, b) => a.title.localeCompare(b.title, 'zh-CN'))
  }
  if (settingsStore.settings.feedSortOrder === 'unread') {
    return [...list].sort((a, b) => feedStore.unreadCount(b.id) - feedStore.unreadCount(a.id))
  }
  return [...list].sort((a, b) => a.sortOrder - b.sortOrder)
}

function isCollapsed(key: string): boolean {
  return collapsed.value.includes(key)
}

function toggleCollapse(key: string): void {
  const index = collapsed.value.indexOf(key)
  if (index >= 0) collapsed.value.splice(index, 1)
  else collapsed.value.push(key)
}

function toggleManage(): void {
  manageMode.value = !manageMode.value
  selected.value = []
}

function toggleSelected(id: string): void {
  const index = selected.value.indexOf(id)
  if (index >= 0) selected.value.splice(index, 1)
  else selected.value.push(id)
}

function selectAll(): void {
  selected.value = selected.value.length === feedStore.feeds.length
    ? []
    : feedStore.feeds.map((f) => f.id)
}

async function applyBatchCategory(): Promise<void> {
  if (!selected.value.length) return
  await feedStore.batchSetCategory([...selected.value], batchCategory.value || null)
  ui.toast(`已将 ${selected.value.length} 个订阅移动分类`, 'success')
  selected.value = []
}

async function batchDelete(): Promise<void> {
  if (!selected.value.length) return
  if (!window.confirm(`删除选中的 ${selected.value.length} 个订阅及其所有缓存文章？此操作不可撤销。`)) return
  const count = selected.value.length
  await feedStore.batchRemove([...selected.value])
  selected.value = []
  ui.toast(`已删除 ${count} 个订阅`, 'success')
}
</script>

<template>
  <aside class="flex h-full w-full flex-col bg-white dark:bg-[#171a1f]">
    <div class="flex items-center gap-2.5 px-4 py-4">
      <div class="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500 text-white">
        <Rss class="h-5 w-5" />
      </div>
      <div class="min-w-0">
        <p class="truncate text-[15px] font-semibold tracking-tight text-ink dark:text-white">Feed Hub</p>
        <p class="truncate text-[10px] text-ink-faint">Your feeds, one simple place.</p>
      </div>
    </div>

    <div class="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
      <nav class="space-y-0.5">
        <button
          v-for="item in navItems"
          :key="item.name"
          class="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors"
          :class="active(item.name) ? 'bg-brand-50 font-medium text-brand-600 dark:bg-brand-500/10 dark:text-brand-500' : 'text-ink-muted hover:bg-surface-muted dark:text-[#a8adb6] dark:hover:bg-white/5'"
          @click="go(item.to)"
        >
          <component :is="item.icon" class="h-4 w-4 shrink-0" />
          <span class="flex-1 truncate">{{ item.label }}</span>
          <span v-if="item.count" class="text-[11px] text-ink-faint">{{ item.count }}</span>
        </button>
      </nav>

      <div class="mt-6 flex items-center justify-between gap-1 px-2.5">
        <span class="text-[11px] font-medium uppercase tracking-wider text-ink-faint">我的订阅</span>
        <div class="flex items-center">
          <button class="icon-btn h-6 w-6" :title="manageMode ? '退出批量管理' : '批量管理订阅'" @click="toggleManage">
            <X v-if="manageMode" class="h-3.5 w-3.5" />
            <ListChecks v-else class="h-3.5 w-3.5" />
          </button>
          <button class="icon-btn h-6 w-6" title="添加订阅" @click="ui.openModal('add-feed')"><Plus class="h-3.5 w-3.5" /></button>
        </div>
      </div>

      <div class="mt-2 flex items-center gap-1.5 rounded-lg bg-surface-muted px-2 py-1.5 dark:bg-white/5">
        <Search class="h-3.5 w-3.5 shrink-0 text-ink-faint" />
        <input
          v-model="search"
          class="min-w-0 flex-1 bg-transparent text-xs text-ink outline-none placeholder:text-ink-faint dark:text-[#e8eaed]"
          placeholder="筛选订阅…"
          aria-label="筛选订阅"
          autocomplete="off"
          autocapitalize="off"
          autocorrect="off"
          spellcheck="false"
        />
        <button v-if="search" class="icon-btn h-5 w-5" title="清除筛选" @click="search = ''"><X class="h-3 w-3" /></button>
      </div>

      <div class="mt-2 space-y-3">
        <div v-for="category in categoryStore.categories" :key="category.id">
          <div class="flex items-center">
            <button
              class="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-ink-muted hover:bg-surface-muted dark:text-[#9aa1ac] dark:hover:bg-white/5"
              :class="route.name === 'category' && route.params.id === category.id ? 'text-brand-500' : ''"
              @click="go(`/category/${category.id}`)"
            >
              <span class="h-1.5 w-1.5 rounded-full bg-brand-500/60" />
              <span class="flex-1 truncate">{{ category.name }}</span>
              <span class="text-[10px] text-ink-faint">{{ feedsOf(category.id).length }}</span>
            </button>
            <button class="icon-btn h-6 w-6" :title="isCollapsed(category.id) ? '展开分组' : '折叠分组'" @click="toggleCollapse(category.id)">
              <ChevronRight v-if="isCollapsed(category.id)" class="h-3.5 w-3.5" />
              <ChevronDown v-else class="h-3.5 w-3.5" />
            </button>
          </div>
          <div v-if="!isCollapsed(category.id)" class="ml-3 space-y-0.5 border-l border-surface-border pl-2 dark:border-white/10">
            <div v-for="feed in feedsOf(category.id)" :key="feed.id" class="group flex items-center">
              <input
                v-if="manageMode"
                type="checkbox"
                class="mr-1 h-3.5 w-3.5 shrink-0 accent-brand-500"
                :checked="selected.includes(feed.id)"
                :aria-label="`选择 ${feed.title}`"
                @change="toggleSelected(feed.id)"
              />
              <button
                class="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] transition-colors"
                :class="route.name === 'feed' && route.params.id === feed.id ? 'bg-brand-50 font-medium text-brand-600 dark:bg-brand-500/10 dark:text-brand-500' : 'text-ink-muted hover:bg-surface-muted dark:text-[#a8adb6] dark:hover:bg-white/5'"
                @click="manageMode ? toggleSelected(feed.id) : go(`/feed/${feed.id}`)"
              >
                <span class="flex h-5 w-5 shrink-0 items-center justify-center overflow-hidden rounded bg-surface-muted text-[10px] font-semibold text-ink-muted dark:bg-white/5">
                  {{ feed.title.slice(0, 1).toUpperCase() }}
                </span>
                <span class="flex-1 truncate">{{ feed.title }}</span>
                <span v-if="feedStore.unreadCount(feed.id)" class="rounded-full bg-brand-500/10 px-1.5 text-[10px] font-medium text-brand-500">
                  {{ feedStore.unreadCount(feed.id) }}
                </span>
              </button>
              <template v-if="!manageMode">
                <button
                  v-if="manualSort"
                  class="icon-btn h-6 w-6 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus:opacity-100"
                  title="上移"
                  @click="feedStore.move(feed.id, -1)"
                ><ArrowUp class="h-3.5 w-3.5" /></button>
                <button
                  v-if="manualSort"
                  class="icon-btn h-6 w-6 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus:opacity-100"
                  title="下移"
                  @click="feedStore.move(feed.id, 1)"
                ><ArrowDown class="h-3.5 w-3.5" /></button>
                <button class="icon-btn h-6 w-6 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus:opacity-100" title="订阅设置" @click.stop="ui.openModal('edit-feed', feed.id)">
                  <Settings2 class="h-3.5 w-3.5" />
                </button>
              </template>
            </div>
            <p v-if="!feedsOf(category.id).length" class="px-2 py-1 text-[11px] text-ink-faint">暂无订阅</p>
          </div>
        </div>

        <div v-if="feedsOf(null).length">
          <p class="px-2.5 py-1.5 text-xs font-medium text-ink-muted">未分类</p>
          <div class="ml-3 space-y-0.5 border-l border-surface-border pl-2 dark:border-white/10">
            <div v-for="feed in feedsOf(null)" :key="feed.id" class="group flex items-center">
              <input
                v-if="manageMode"
                type="checkbox"
                class="mr-1 h-3.5 w-3.5 shrink-0 accent-brand-500"
                :checked="selected.includes(feed.id)"
                :aria-label="`选择 ${feed.title}`"
                @change="toggleSelected(feed.id)"
              />
              <button
                class="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] text-ink-muted hover:bg-surface-muted dark:text-[#a8adb6] dark:hover:bg-white/5"
                @click="manageMode ? toggleSelected(feed.id) : go(`/feed/${feed.id}`)"
              >
                <span class="flex-1 truncate">{{ feed.title }}</span>
                <span v-if="feedStore.unreadCount(feed.id)" class="text-[10px] text-brand-500">{{ feedStore.unreadCount(feed.id) }}</span>
              </button>
              <template v-if="!manageMode">
                <button v-if="manualSort" class="icon-btn h-6 w-6 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus:opacity-100" title="上移" @click="feedStore.move(feed.id, -1)"><ArrowUp class="h-3.5 w-3.5" /></button>
                <button v-if="manualSort" class="icon-btn h-6 w-6 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus:opacity-100" title="下移" @click="feedStore.move(feed.id, 1)"><ArrowDown class="h-3.5 w-3.5" /></button>
                <button class="icon-btn h-6 w-6 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus:opacity-100" title="订阅设置" @click.stop="ui.openModal('edit-feed', feed.id)"><Settings2 class="h-3.5 w-3.5" /></button>
              </template>
            </div>
          </div>
        </div>
      </div>
    </div>

    <div v-if="manageMode" class="space-y-2 border-t border-surface-border p-2 dark:border-white/10">
      <div class="flex items-center justify-between text-[11px] text-ink-muted dark:text-[#a8adb6]">
        <span>已选 {{ selected.length }} / {{ feedStore.feeds.length }}</span>
        <button class="text-brand-500" @click="selectAll">{{ selected.length === feedStore.feeds.length ? '取消全选' : '全选' }}</button>
      </div>
      <div class="flex gap-1.5">
        <select v-model="batchCategory" class="input min-w-0 flex-1 py-1.5 text-xs" aria-label="批量移动到的分类">
          <option value="">未分类</option>
          <option v-for="category in categoryStore.categories" :key="category.id" :value="category.id">{{ category.name }}</option>
        </select>
        <button class="btn-outline px-2 py-1.5 text-xs" :disabled="!selected.length" @click="applyBatchCategory">移动</button>
        <button class="btn-outline px-2 py-1.5 text-xs text-red-500" :disabled="!selected.length" @click="batchDelete"><Trash2 class="h-3.5 w-3.5" /></button>
      </div>
    </div>

    <div class="space-y-0.5 border-t border-surface-border p-2 dark:border-white/10">
      <button class="btn-ghost w-full justify-start" @click="ui.openModal('add-feed')"><Plus class="h-4 w-4" />添加订阅</button>
      <button class="btn-ghost w-full justify-start" @click="ui.openModal('discover')"><Compass class="h-4 w-4" />发现订阅</button>
      <button class="btn-ghost w-full justify-start" @click="ui.openModal('import-opml')"><FileUp class="h-4 w-4" />OPML 导入</button>
      <button class="btn-ghost w-full justify-start" @click="downloadOpml(feedStore.feeds, categoryStore.categories)"><Download class="h-4 w-4" />OPML 导出</button>
      <button class="btn-ghost w-full justify-start" @click="ui.openModal('settings')"><Settings class="h-4 w-4" />设置</button>
      <p class="px-2.5 pb-1 pt-2 text-[11px] text-ink-faint">{{ feedStore.feeds.length }} 个订阅 · {{ totalUnread }} 篇未读</p>
    </div>
  </aside>
</template>
