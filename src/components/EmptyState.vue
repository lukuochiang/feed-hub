<script setup lang="ts">
import { ref } from 'vue'
import { FileUp, Plus, Rss } from 'lucide-vue-next'
import { SAMPLE_FEEDS } from '@/database/defaults'
import { useFeedStore } from '@/stores/feeds'
import { useUiStore } from '@/stores/ui'

defineProps<{ hasFeeds: boolean; filtered?: boolean }>()
const emit = defineEmits<{ 'clear-filter': [] }>()

const feedStore = useFeedStore()
const ui = useUiStore()
const busy = ref('')

async function addSample(item: (typeof SAMPLE_FEEDS)[number]): Promise<void> {
  busy.value = item.url
  try {
    const feed = await feedStore.add(item.url, { title: item.title, categoryId: item.categoryId })
    ui.toast(`已添加 ${feed.title}`, 'success')
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '添加失败', 'error')
  } finally {
    busy.value = ''
  }
}
</script>

<template>
  <div class="flex h-full items-center justify-center overflow-y-auto px-5 py-10">
    <div v-if="!hasFeeds" class="w-full max-w-lg text-center">
      <div class="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-500 dark:bg-brand-500/10">
        <Rss class="h-7 w-7" />
      </div>
      <h1 class="mt-5 text-2xl font-semibold tracking-tight text-ink dark:text-white">Welcome to Feed Hub.</h1>
      <p class="mx-auto mt-2 max-w-md text-sm leading-6 text-ink-muted dark:text-[#9aa1ac]">
        Bring all your favorite feeds into one simple place.<br />
        把你关注的博客、新闻与社区，聚合到一个简洁的阅读空间。
      </p>
      <div class="mt-6 flex flex-wrap items-center justify-center gap-2">
        <button class="btn-primary" @click="ui.openModal('add-feed')"><Plus class="h-4 w-4" />添加第一个订阅源</button>
        <button class="btn-outline" @click="ui.openModal('import-opml')"><FileUp class="h-4 w-4" />导入 OPML</button>
      </div>

      <div class="mt-10 text-left">
        <p class="mb-3 text-xs font-medium uppercase tracking-wider text-ink-faint">试试这些真实可用的订阅源</p>
        <div class="grid gap-2 sm:grid-cols-2">
          <button
            v-for="item in SAMPLE_FEEDS"
            :key="item.url"
            class="card flex items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:border-brand-500/40 disabled:opacity-60"
            :disabled="!!busy"
            @click="addSample(item)"
          >
            <span class="min-w-0">
              <span class="block truncate text-sm font-medium text-ink dark:text-white">{{ item.title }}</span>
              <span class="block truncate text-xs text-ink-faint">{{ item.url }}</span>
            </span>
            <span class="shrink-0 text-xs font-medium text-brand-500">{{ busy === item.url ? '添加中…' : '添加' }}</span>
          </button>
        </div>
      </div>
      <p class="mt-8 text-xs text-ink-faint">你的订阅与阅读数据只保存在本浏览器，不会上传到服务器。</p>
    </div>

    <div v-else class="max-w-sm text-center">
      <h2 class="text-lg font-semibold text-ink dark:text-white">{{ filtered ? '这里还没有文章' : '暂无文章' }}</h2>
      <p class="mt-2 text-sm leading-6 text-ink-muted dark:text-[#9aa1ac]">
        {{ filtered ? '试试切换筛选条件，或刷新订阅获取最新内容。' : '添加订阅源或刷新全部订阅，文章会出现在这里。' }}
      </p>
      <button v-if="filtered" class="btn-outline mt-5" @click="emit('clear-filter')">查看全部文章</button>
      <button v-else class="btn-primary mt-5" @click="ui.openModal('add-feed')"><Plus class="h-4 w-4" />添加订阅</button>
    </div>
  </div>
</template>
