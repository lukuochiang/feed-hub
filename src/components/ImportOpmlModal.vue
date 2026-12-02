<script setup lang="ts">
import { ref } from 'vue'
import { Check, FileUp, LoaderCircle } from 'lucide-vue-next'
import ModalShell from './ModalShell.vue'
import { parseOpml } from '@/services/opml'
import { normalizeFeedUrl } from '@/utils/url'
import { useFeedStore } from '@/stores/feeds'
import { useUiStore } from '@/stores/ui'
import type { OpmlFeed } from '@/types'

const feedStore = useFeedStore()
const ui = useUiStore()

const fileInput = ref<HTMLInputElement | null>(null)
const fileName = ref('')
const feeds = ref<OpmlFeed[]>([])
const selected = ref<number[]>([])
const duplicates = ref<string[]>([])
const errors = ref<string[]>([])
const importing = ref(false)
const result = ref<{ added: number; skipped: number; failed: string[] } | null>(null)

async function onFileChange(event: Event): Promise<void> {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  feeds.value = []
  selected.value = []
  duplicates.value = []
  errors.value = []
  result.value = null
  fileName.value = file?.name || ''
  if (!file) return

  try {
    const items = parseOpml(await file.text())
    const seen = new Set(feedStore.feeds.map((f) => f.url))
    for (const item of items) {
      try {
        const url = normalizeFeedUrl(item.xmlUrl)
        if (seen.has(url)) {
          duplicates.value.push(item.title)
          continue
        }
        seen.add(url)
        feeds.value.push({ ...item, xmlUrl: url })
      } catch {
        errors.value.push(`${item.title}: 地址无效`)
      }
    }
    selected.value = feeds.value.map((_, index) => index)
    if (!feeds.value.length && !errors.value.length) errors.value.push('文件中没有可导入的订阅源')
  } catch (error) {
    errors.value.push(error instanceof Error ? error.message : '解析失败')
  }
}

function toggle(index: number): void {
  selected.value = selected.value.includes(index)
    ? selected.value.filter((i) => i !== index)
    : [...selected.value, index]
}

async function confirm(): Promise<void> {
  if (!selected.value.length || importing.value) return
  importing.value = true
  try {
    const chosen = selected.value.map((i) => feeds.value[i]).filter(Boolean)
    result.value = await feedStore.importFromOpml(chosen)
    ui.toast(`导入完成：新增 ${result.value.added} 个，跳过 ${result.value.skipped} 个`, 'success')
  } catch (error) {
    errors.value.push(error instanceof Error ? error.message : '导入失败')
  } finally {
    importing.value = false
  }
}
</script>

<template>
  <ModalShell title="导入 OPML" subtitle="支持 OPML 2.0，可先确认再导入" wide @close="ui.closeModal()">
    <div class="space-y-4">
      <label class="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-surface-border px-4 py-6 text-sm text-ink-muted hover:border-brand-500/50 dark:border-white/15 dark:text-[#a8adb6]">
        <FileUp class="h-5 w-5" />
        <span>{{ fileName || '点击选择 .opml / .xml 文件' }}</span>
        <input ref="fileInput" type="file" accept=".opml,.xml,application/xml,text/xml" class="hidden" @change="onFileChange" />
      </label>

      <div v-if="errors.length" class="space-y-1">
        <p v-for="message in errors" :key="message" class="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600 dark:bg-red-500/10 dark:text-red-300">{{ message }}</p>
      </div>
      <p v-if="duplicates.length" class="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
        已存在，不重复导入：{{ duplicates.join('、') }}
      </p>

      <div v-if="feeds.length" class="max-h-64 overflow-y-auto rounded-xl border border-surface-border dark:border-white/10">
        <div class="flex items-center justify-between border-b border-surface-border px-3 py-2 dark:border-white/10">
          <span class="text-xs text-ink-muted dark:text-[#a8adb6]">选择要导入的订阅（{{ selected.length }}/{{ feeds.length }}）</span>
          <button class="text-xs text-brand-500" @click="selected = selected.length === feeds.length ? [] : feeds.map((_, i) => i)">
            {{ selected.length === feeds.length ? '取消全选' : '全选' }}
          </button>
        </div>
        <label v-for="(item, index) in feeds" :key="item.xmlUrl" class="flex cursor-pointer items-center gap-3 border-b border-surface-border px-3 py-2.5 last:border-0 dark:border-white/[0.07]">
          <input type="checkbox" class="h-4 w-4 accent-brand-500" :checked="selected.includes(index)" @change="toggle(index)" />
          <span class="min-w-0 flex-1">
            <span class="block truncate text-xs font-medium text-ink dark:text-white">{{ item.title }}</span>
            <span class="block truncate text-[11px] text-ink-faint">{{ item.xmlUrl }}</span>
          </span>
          <span v-if="item.category" class="shrink-0 rounded bg-surface-muted px-1.5 py-0.5 text-[10px] text-ink-muted dark:bg-white/5">{{ item.category }}</span>
        </label>
      </div>

      <div v-if="result" class="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
        新增 {{ result.added }} 个 · 跳过 {{ result.skipped }} 个·失败 {{ result.failed.length }} 个
        <p v-for="message in result.failed" :key="message" class="mt-1 break-all">{{ message }}</p>
      </div>

      <div class="flex justify-end gap-2">
        <button class="btn-outline" @click="ui.closeModal()">{{ result ? '完成' : '取消' }}</button>
        <button class="btn-primary" :disabled="!selected.length || importing" @click="confirm">
          <LoaderCircle v-if="importing" class="h-4 w-4 animate-spin" />
          <Check v-else class="h-4 w-4" />
          {{ importing ? '导入中…' : `确认导入 ${selected.length || ''}` }}
        </button>
      </div>
    </div>
  </ModalShell>
</template>
