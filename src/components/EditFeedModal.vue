<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { LoaderCircle, RefreshCw, Trash2 } from 'lucide-vue-next'
import ModalShell from './ModalShell.vue'
import { useFeedStore } from '@/stores/feeds'
import { useCategoryStore } from '@/stores/categories'
import { useUiStore } from '@/stores/ui'
import { formatDateTime } from '@/utils/date'

const feedStore = useFeedStore()
const categoryStore = useCategoryStore()
const ui = useUiStore()

const feed = computed(() => feedStore.feeds.find((f) => f.id === ui.modalFeedId) || null)
const title = ref('')
const url = ref('')
const categoryId = ref('')
const busy = ref(false)
const error = ref('')

watch(feed, (value) => {
  title.value = value?.title || ''
  url.value = value?.url || ''
  categoryId.value = value?.categoryId || ''
}, { immediate: true })

async function save(): Promise<void> {
  if (!feed.value || !title.value.trim() || !url.value.trim()) return
  busy.value = true
  error.value = ''
  try {
    if (url.value.trim() !== feed.value.url) await feedStore.changeUrl(feed.value.id, url.value)
    await feedStore.update(feed.value.id, { title: title.value, categoryId: categoryId.value || null })
    ui.toast('订阅信息已保存', 'success')
    ui.closeModal()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '保存失败'
  } finally {
    busy.value = false
  }
}

async function refresh(): Promise<void> {
  if (!feed.value) return
  busy.value = true
  try {
    await feedStore.refresh(feed.value.id)
    ui.toast('订阅已刷新', 'success')
  } catch (err) {
    ui.toast(err instanceof Error ? err.message : '刷新失败', 'error')
  } finally {
    busy.value = false
  }
}

async function remove(): Promise<void> {
  if (!feed.value) return
  if (!window.confirm(`确定删除「${feed.value.title}」及其所有缓存文章吗？此操作不可撤销。`)) return
  busy.value = true
  await feedStore.remove(feed.value.id)
  ui.toast('订阅已删除', 'success')
  ui.closeModal()
}
</script>

<template>
  <ModalShell v-if="feed" title="订阅设置" subtitle="修改名称、分类或手动刷新" @close="ui.closeModal()">
    <div class="space-y-4">
      <div>
        <label class="mb-1.5 block text-xs font-medium text-ink-muted dark:text-[#a8adb6]" for="edit-url">订阅地址</label>
        <input id="edit-url" v-model="url" class="input" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" />
        <p class="mt-1.5 text-[11px] text-ink-faint">更换地址会先验证新源，成功后保留原有文章、已读与收藏状态。</p>
      </div>
      <div>
        <label class="mb-1.5 block text-xs font-medium text-ink-muted dark:text-[#a8adb6]" for="edit-title">订阅名称</label>
        <input id="edit-title" v-model="title" class="input" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" />
      </div>
      <div>
        <label class="mb-1.5 block text-xs font-medium text-ink-muted dark:text-[#a8adb6]" for="edit-category">分类</label>
        <select id="edit-category" v-model="categoryId" class="input">
          <option value="">未分类</option>
          <option v-for="category in categoryStore.categories" :key="category.id" :value="category.id">{{ category.name }}</option>
        </select>
      </div>
      <div class="rounded-lg bg-surface-muted px-3 py-2 dark:bg-white/5">
        <p class="break-all text-[11px] text-ink-muted dark:text-[#9aa1ac]">{{ feed.url }}</p>
        <p class="mt-1 text-[11px] text-ink-faint">最近更新：{{ formatDateTime(feed.lastFetchedAt) }}</p>
        <p v-if="feed.lastError" class="mt-1 text-[11px] text-red-500">上次失败：{{ feed.lastError }}</p>
      </div>
      <p v-if="error" class="text-xs text-red-500">{{ error }}</p>
      <div class="flex flex-wrap items-center justify-between gap-2 pt-1">
        <button class="btn-ghost text-red-500 hover:text-red-600" :disabled="busy" @click="remove"><Trash2 class="h-4 w-4" />删除</button>
        <div class="flex gap-2">
          <button class="btn-outline" :disabled="busy" @click="refresh"><RefreshCw class="h-4 w-4" :class="busy ? 'animate-spin' : ''" />刷新</button>
          <button class="btn-primary" :disabled="busy || !title.trim()" @click="save"><LoaderCircle v-if="busy" class="h-4 w-4 animate-spin" />保存</button>
        </div>
      </div>
    </div>
  </ModalShell>
</template>
