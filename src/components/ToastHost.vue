<script setup lang="ts">
import { CheckCircle2, Info, X, XCircle } from 'lucide-vue-next'
import { useUiStore } from '@/stores/ui'

const ui = useUiStore()
</script>

<template>
  <div class="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2" aria-live="polite">
    <div
      v-for="item in ui.toasts"
      :key="item.id"
      class="pointer-events-auto flex items-start gap-2 rounded-xl border border-surface-border bg-white px-3 py-2.5 text-sm shadow-lg dark:border-white/10 dark:bg-[#232830]"
    >
      <CheckCircle2 v-if="item.type === 'success'" class="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
      <XCircle v-else-if="item.type === 'error'" class="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
      <Info v-else class="mt-0.5 h-4 w-4 shrink-0 text-brand-500" />
      <span class="flex-1 leading-5 text-ink dark:text-[#e8eaed]">{{ item.message }}</span>
      <button class="text-ink-faint hover:text-ink dark:hover:text-white" aria-label="关闭提示" @click="ui.toasts = ui.toasts.filter((t) => t.id !== item.id)">
        <X class="h-4 w-4" />
      </button>
    </div>
  </div>
</template>
