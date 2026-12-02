<script setup lang="ts">
import { ref } from 'vue'
import { LoaderCircle, Plus, Search } from 'lucide-vue-next'
import ModalShell from './ModalShell.vue'
import { discoverFeeds } from '@/services/rssProxy'
import { useFeedStore } from '@/stores/feeds'
import { useCategoryStore } from '@/stores/categories'
import { useUiStore } from '@/stores/ui'
import type { FeedCandidate } from '@/types'

const feedStore = useFeedStore()
const categoryStore = useCategoryStore()
const ui = useUiStore()

const url = ref('')
const categoryId = ref('')
const submitting = ref(false)
const detecting = ref(false)
const candidates = ref<FeedCandidate[]>([])
const error = ref('')

async function detect(): Promise<void> {
  if (detecting.value || !url.value.trim()) return
  detecting.value = true
  error.value = ''
  candidates.value = []
  try {
    candidates.value = await discoverFeeds(url.value.trim())
  } catch (err) {
    error.value = err instanceof Error ? err.message : '检测失败，可直接填写订阅地址'
  } finally {
    detecting.value = false
  }
}

async function submit(): Promise<void> {
  if (submitting.value) return
  error.value = ''
  submitting.value = true
  try {
    const feed = await feedStore.add(url.value, { categoryId: categoryId.value || null })
    ui.toast(`已添加「${feed.title}」`, 'success')
    ui.closeModal()
  } catch (err) {
    error.value = err instanceof Error ? err.message : '添加失败'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <ModalShell title="添加订阅" subtitle="支持 RSS / Atom / JSON Feed / GitHub / YouTube" @close="ui.closeModal()">
    <form class="space-y-4" @submit.prevent="submit">
      <div>
        <label class="mb-1.5 block text-xs font-medium text-ink-muted dark:text-[#a8adb6]" for="feed-url">订阅地址</label>
        <input
          id="feed-url"
          v-model="url"
          class="input"
          type="url"
          placeholder="https://example.com/feed.xml"
          autocomplete="off"
          autocapitalize="off"
          autocorrect="off"
          spellcheck="false"
          required
          autofocus
        />
        <div class="mt-1.5 flex items-center justify-between gap-2">
          <p class="text-[11px] text-ink-faint">例如 https://hnrss.org/frontpage</p>
          <button type="button" class="text-[11px] font-medium text-brand-500 hover:text-brand-600" :disabled="detecting || !url.trim()" @click="detect">
            {{ detecting ? '检测中…' : '从网站检测订阅源' }}
          </button>
        </div>
        <div v-if="candidates.length" class="mt-2 space-y-1">
          <button
            v-for="candidate in candidates"
            :key="candidate.url"
            type="button"
            class="flex w-full items-center gap-2 rounded-lg bg-surface-muted px-2 py-1.5 text-left text-[11px] text-ink-muted hover:text-brand-500 dark:bg-white/5 dark:text-[#a8adb6]"
            @click="url = candidate.url; candidates = []"
          >
            <Search class="h-3 w-3 shrink-0" />
            <span class="min-w-0 flex-1 truncate">{{ candidate.title }}</span>
            <span class="min-w-0 flex-1 truncate text-ink-faint">{{ candidate.url }}</span>
          </button>
        </div>
      </div>
      <div>
        <label class="mb-1.5 block text-xs font-medium text-ink-muted dark:text-[#a8adb6]" for="feed-category">分类</label>
        <select id="feed-category" v-model="categoryId" class="input">
          <option value="">未分类</option>
          <option v-for="category in categoryStore.categories" :key="category.id" :value="category.id">{{ category.name }}</option>
        </select>
      </div>
      <p v-if="error" class="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600 dark:bg-red-500/10 dark:text-red-300">{{ error }}</p>
      <div class="flex justify-end gap-2 pt-1">
        <button type="button" class="btn-outline" @click="ui.closeModal()">取消</button>
        <button type="submit" class="btn-primary" :disabled="submitting || !url.trim()">
          <LoaderCircle v-if="submitting" class="h-4 w-4 animate-spin" />
          <Plus v-else class="h-4 w-4" />
          {{ submitting ? '正在获取…' : '添加订阅' }}
        </button>
      </div>
    </form>
  </ModalShell>
</template>
