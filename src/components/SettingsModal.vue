<script setup lang="ts">
import { ref } from 'vue'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-vue-next'
import ModalShell from './ModalShell.vue'
import { clearAiCache } from '@/services/ai'
import { useSettingsStore } from '@/stores/settings'
import { useArticleStore } from '@/stores/articles'
import { useCategoryStore } from '@/stores/categories'
import { useUiStore } from '@/stores/ui'
import type { ThemeMode, ViewMode } from '@/types'

type SettingsTab = 'general' | 'feeds' | 'ai' | 'data'
const tabs: { id: SettingsTab; label: string }[] = [
  { id: 'general', label: '常规' },
  { id: 'feeds', label: '订阅与分类' },
  { id: 'ai', label: 'AI 助手' },
  { id: 'data', label: '数据' },
]

const settingsStore = useSettingsStore()
const articleStore = useArticleStore()
const categoryStore = useCategoryStore()
const ui = useUiStore()
const busy = ref(false)
const newCategory = ref('')
const activeTab = ref<SettingsTab>('general')

async function addCategory(): Promise<void> {
  const name = newCategory.value.trim()
  if (!name) return
  try {
    await categoryStore.add(name)
    newCategory.value = ''
  } catch (error) {
    ui.toast(error instanceof Error ? error.message : '添加失败', 'error')
  }
}

async function renameCategory(id: string, event: Event): Promise<void> {
  const name = (event.target as HTMLInputElement).value.trim()
  const old = categoryStore.categories.find((c) => c.id === id)?.name
  if (!name || name === old) return
  await categoryStore.rename(id, name)
}

async function removeCategory(id: string): Promise<void> {
  const category = categoryStore.categories.find((c) => c.id === id)
  if (!category || !window.confirm(`删除分类「${category.name}」？该分类下的订阅会变为未分类。`)) return
  await categoryStore.remove(id)
  ui.toast('分类已删除', 'success')
}

const themes: { value: ThemeMode; label: string }[] = [
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
  { value: 'system', label: '跟随系统' },
]
const views: { value: ViewMode; label: string }[] = [
  { value: 'all', label: '全部文章' },
  { value: 'unread', label: '未读文章' },
  { value: 'read', label: '已读文章' },
  { value: 'starred', label: '已收藏' },
  { value: 'recent', label: '最近阅读' },
]

async function set<K extends keyof typeof settingsStore.settings>(key: K, value: (typeof settingsStore.settings)[K]): Promise<void> {
  await settingsStore.update({ [key]: value } as never)
}

async function clearCache(): Promise<void> {
  if (!window.confirm('清理所有非收藏文章缓存？收藏的文章会保留。')) return
  busy.value = true
  const removed = await articleStore.prune(0)
  busy.value = false
  ui.toast(`已清理 ${removed} 篇文章缓存`, 'success')
}

async function clearAi(): Promise<void> {
  if (!window.confirm('清除所有本地 AI 结果缓存？')) return
  await clearAiCache()
  ui.toast('AI 缓存已清除', 'success')
}
</script>

<template>
  <ModalShell title="设置" subtitle="设置与数据均保存在本浏览器" @close="ui.closeModal()">
    <div class="space-y-4">
      <div class="flex gap-1 overflow-x-auto border-b border-surface-border pb-2 dark:border-white/10" role="tablist" aria-label="设置分类">
        <button
          v-for="tab in tabs"
          :key="tab.id"
          role="tab"
          :aria-selected="activeTab === tab.id"
          class="shrink-0 rounded-full px-3 py-1.5 text-xs transition-colors"
          :class="activeTab === tab.id ? 'bg-brand-500 text-white' : 'bg-surface-muted text-ink-muted hover:text-brand-500 dark:bg-white/5 dark:text-[#a8adb6]'"
          @click="activeTab = tab.id"
        >{{ tab.label }}</button>
      </div>

      <div v-if="activeTab === 'general'" class="space-y-5" role="tabpanel">
        <div>
          <p class="mb-2 text-xs font-medium text-ink-muted dark:text-[#a8adb6]">外观主题</p>
          <div class="grid grid-cols-3 gap-2">
            <button
              v-for="theme in themes"
              :key="theme.value"
              class="btn-outline justify-center"
              :class="settingsStore.settings.theme === theme.value ? 'border-brand-500 text-brand-500' : ''"
              @click="set('theme', theme.value)"
            >{{ theme.label }}</button>
          </div>
        </div>

        <div>
          <label class="mb-1.5 block text-xs font-medium text-ink-muted dark:text-[#a8adb6]" for="default-view">默认视图</label>
          <select id="default-view" class="input" :value="settingsStore.settings.defaultView" @change="set('defaultView', ($event.target as HTMLSelectElement).value as ViewMode)">
            <option v-for="view in views" :key="view.value" :value="view.value">{{ view.label }}</option>
          </select>
        </div>

        <div>
          <label class="mb-1.5 block text-xs font-medium text-ink-muted dark:text-[#a8adb6]" for="refresh-interval">自动刷新间隔</label>
          <select id="refresh-interval" class="input" :value="settingsStore.settings.refreshInterval" @change="set('refreshInterval', Number(($event.target as HTMLSelectElement).value))">
            <option :value="0">不自动刷新</option>
            <option :value="5">每 5 分钟</option>
            <option :value="15">每 15 分钟</option>
            <option :value="30">每 30 分钟</option>
            <option :value="60">每 60 分钟</option>
          </select>
        </div>

        <div>
          <label class="mb-1.5 block text-xs font-medium text-ink-muted dark:text-[#a8adb6]" for="sort-order">文章排序</label>
          <select id="sort-order" class="input" :value="settingsStore.settings.articleSortOrder" @change="set('articleSortOrder', ($event.target as HTMLSelectElement).value as 'newest' | 'oldest')">
            <option value="newest">最新优先</option>
            <option value="oldest">最早优先</option>
          </select>
        </div>

        <div>
          <label class="mb-1.5 block text-xs font-medium text-ink-muted dark:text-[#a8adb6]" for="exclude-keywords">排除关键词（内容过滤）</label>
          <input
            id="exclude-keywords"
            class="input"
            :value="settingsStore.settings.excludeKeywords"
            placeholder="广告, 推广, 招聘（逗号分隔）"
            autocomplete="off"
            autocapitalize="off"
            autocorrect="off"
            spellcheck="false"
            @change="set('excludeKeywords', ($event.target as HTMLInputElement).value)"
          />
          <p class="mt-1.5 text-[11px] text-ink-faint">标题或摘要命中任一关键词的文章不会出现在信息流中。</p>
        </div>
      </div>

      <div v-else-if="activeTab === 'feeds'" class="space-y-5" role="tabpanel">
        <div>
          <label class="mb-1.5 block text-xs font-medium text-ink-muted dark:text-[#a8adb6]" for="feed-sort-order">订阅排序</label>
          <select id="feed-sort-order" class="input" :value="settingsStore.settings.feedSortOrder" @change="set('feedSortOrder', ($event.target as HTMLSelectElement).value as 'manual' | 'name' | 'unread')">
            <option value="manual">手动排序（可上移/下移）</option>
            <option value="name">按名称</option>
            <option value="unread">按未读数</option>
          </select>
        </div>

        <div>
          <p class="mb-2 text-xs font-medium text-ink-muted dark:text-[#a8adb6]">订阅分类</p>
          <div class="space-y-1.5">
            <div v-for="category in categoryStore.categories" :key="category.id" class="flex items-center gap-2">
              <input
                class="input flex-1 py-1.5"
                :value="category.name"
                :aria-label="`重命名分类 ${category.name}`"
                @change="renameCategory(category.id, $event)"
              />
              <button class="icon-btn" :title="`上移分类 ${category.name}`" @click="categoryStore.move(category.id, -1)"><ArrowUp class="h-3.5 w-3.5" /></button>
              <button class="icon-btn" :title="`下移分类 ${category.name}`" @click="categoryStore.move(category.id, 1)"><ArrowDown class="h-3.5 w-3.5" /></button>
              <button class="icon-btn text-red-500" :title="`删除分类 ${category.name}`" @click="removeCategory(category.id)"><Trash2 class="h-4 w-4" /></button>
            </div>
            <div class="flex gap-2 pt-1">
              <input v-model="newCategory" class="input flex-1" placeholder="新分类名称" aria-label="新分类名称" @keyup.enter="addCategory" />
              <button class="btn-outline" :disabled="!newCategory.trim()" @click="addCategory"><Plus class="h-4 w-4" />添加</button>
            </div>
          </div>
        </div>
      </div>

      <div v-else-if="activeTab === 'ai'" class="space-y-4" role="tabpanel">
        <div>
          <p class="mb-2 text-xs font-medium text-ink-muted dark:text-[#a8adb6]">AI 阅读助手（可选，默认关闭）</p>
          <label class="mb-3 flex items-center justify-between text-xs text-ink dark:text-[#e8eaed]">
            启用 AI 功能
            <input
              type="checkbox"
              class="h-4 w-4 accent-brand-500"
              :checked="settingsStore.settings.aiEnabled"
              @change="set('aiEnabled', ($event.target as HTMLInputElement).checked)"
            />
          </label>
          <div class="space-y-2">
            <input
              class="input"
              aria-label="AI 服务地址"
              :value="settingsStore.settings.aiEndpoint"
              placeholder="https://api.openai.com/v1/chat/completions 或 http://localhost:11434/v1/chat/completions"
              autocomplete="off"
              autocapitalize="off"
              autocorrect="off"
              spellcheck="false"
              @change="set('aiEndpoint', ($event.target as HTMLInputElement).value.trim())"
            />
            <div class="flex gap-2">
              <input
                class="input flex-1"
                aria-label="AI 模型名称"
                :value="settingsStore.settings.aiModel"
                placeholder="模型名称"
                autocomplete="off"
                autocapitalize="off"
                autocorrect="off"
                spellcheck="false"
                @change="set('aiModel', ($event.target as HTMLInputElement).value.trim())"
              />
              <select class="input w-28" aria-label="翻译目标语言" :value="settingsStore.settings.aiLanguage" @change="set('aiLanguage', ($event.target as HTMLSelectElement).value)">
                <option>中文</option><option>English</option><option>日本語</option>
              </select>
            </div>
            <input
              class="input"
              type="password"
              aria-label="AI API 密钥"
              :value="settingsStore.settings.aiApiKey"
              placeholder="API Key（可选，仅保存在本机）"
              autocomplete="off"
              autocapitalize="off"
              autocorrect="off"
              spellcheck="false"
              @change="set('aiApiKey', ($event.target as HTMLInputElement).value.trim())"
            />
          </div>
          <p class="mt-2 text-[11px] leading-5 text-ink-faint">兼容 OpenAI Chat Completions 的任意端点。只有主动点击生成时才会发送当前文章文本；Feed Hub 的服务器不转发、不保存 AI 请求。</p>
        </div>
      </div>

      <div v-else class="space-y-5" role="tabpanel">
        <div>
          <label class="mb-1.5 block text-xs font-medium text-ink-muted dark:text-[#a8adb6]" for="cache-limit">文章缓存上限（篇）</label>
          <input id="cache-limit" class="input" type="number" min="50" max="10000" step="50" :value="settingsStore.settings.cacheLimit" @change="set('cacheLimit', Math.max(50, Number(($event.target as HTMLInputElement).value) || 500))" />
          <p class="mt-1.5 text-[11px] text-ink-faint">超出上限后自动清理最旧的文章，收藏的文章始终保留。</p>
        </div>

        <div class="border-t border-surface-border pt-4 dark:border-white/10">
          <p class="mb-2 text-xs font-medium text-ink-muted dark:text-[#a8adb6]">数据清理</p>
          <button class="btn-outline text-red-500" :disabled="busy" @click="clearCache"><Trash2 class="h-4 w-4" />清理文章缓存（保留收藏）</button>
          <button class="btn-outline mt-2" @click="clearAi"><Trash2 class="h-4 w-4" />清除本地 AI 缓存</button>
        </div>

        <p class="text-[11px] leading-5 text-ink-faint">Feed Hub 不设账号，也不会把你的订阅或阅读状态上传到服务器。</p>
      </div>
    </div>
  </ModalShell>
</template>
