<script setup lang="ts">
import { computed } from 'vue'
import { Star } from 'lucide-vue-next'
import type { Article, Feed } from '@/types'
import { formatRelativeTime } from '@/utils/date'
import { htmlToText } from '@/utils/sanitize'

const props = defineProps<{ article: Article; feed?: Feed; selected?: boolean }>()
const emit = defineEmits<{ open: [article: Article]; 'toggle-star': [id: string] }>()

const summary = computed(() => htmlToText(props.article.description || props.article.content, 200))
</script>

<template>
  <article
    class="group cursor-pointer border-b border-surface-border px-4 py-3.5 transition-colors dark:border-white/[0.07]"
    :class="selected ? 'bg-brand-50/70 dark:bg-brand-500/10' : 'hover:bg-surface-muted dark:hover:bg-white/[0.03]'"
    @click="emit('open', article)"
  >
    <div class="flex items-start gap-2">
      <div class="min-w-0 flex-1">
        <div class="flex items-center gap-1.5 text-[11px] text-ink-faint">
          <span class="max-w-[45%] truncate">{{ props.feed?.title || '未知来源' }}</span>
          <span>·</span>
          <span class="shrink-0">{{ formatRelativeTime(props.article.publishedAt || props.article.fetchedAt) }}</span>
          <span v-if="!props.article.isRead" class="h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" title="未读" />
        </div>
        <h3
          class="mt-1.5 line-clamp-2 text-[13.5px] leading-5"
          :class="props.article.isRead ? 'font-normal text-ink-muted dark:text-[#9aa1ac]' : 'font-semibold text-ink dark:text-white'"
        >{{ props.article.title }}</h3>
        <p v-if="summary" class="mt-1.5 line-clamp-2 text-xs leading-5 text-ink-faint">{{ summary }}</p>
      </div>
      <button
        class="icon-btn h-7 w-7 shrink-0"
        :class="props.article.isStarred ? 'text-amber-500 opacity-100' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'"
        :title="props.article.isStarred ? '取消收藏' : '收藏'"
        @click.stop="emit('toggle-star', article.id)"
      >
        <Star class="h-4 w-4" :fill="props.article.isStarred ? 'currentColor' : 'none'" />
      </button>
    </div>
  </article>
</template>
