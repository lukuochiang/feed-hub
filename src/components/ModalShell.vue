<script setup lang="ts">
import { onMounted, onUnmounted } from 'vue'
import { X } from 'lucide-vue-next'

const props = defineProps<{ title: string; subtitle?: string; wide?: boolean }>()
const emit = defineEmits<{ close: [] }>()

function onKeydown(event: KeyboardEvent): void {
  if (event.key === 'Escape') emit('close')
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))
</script>

<template>
  <Teleport to="body">
    <div class="fixed inset-0 z-50 flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" @click.self="emit('close')">
      <div
        class="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl border border-surface-border bg-white shadow-2xl dark:border-white/10 dark:bg-[#1a1e24] sm:rounded-2xl"
        :class="wide ? 'sm:max-w-2xl' : 'sm:max-w-md'"
        role="dialog"
        aria-modal="true"
        :aria-label="props.title"
      >
        <div class="flex items-start justify-between gap-4 border-b border-surface-border px-5 py-4 dark:border-white/10">
          <div>
            <h2 class="text-base font-semibold text-ink dark:text-white">{{ props.title }}</h2>
            <p v-if="props.subtitle" class="mt-1 text-xs text-ink-muted dark:text-[#9aa1ac]">{{ props.subtitle }}</p>
          </div>
          <button class="icon-btn -mr-1" aria-label="关闭" @click="emit('close')"><X class="h-4 w-4" /></button>
        </div>
        <div class="px-5 py-5">
          <slot />
        </div>
      </div>
    </div>
  </Teleport>
</template>
