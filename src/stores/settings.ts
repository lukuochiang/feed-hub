import { defineStore } from 'pinia'
import { ref } from 'vue'
import { db } from '@/database/db'
import { DEFAULT_SETTINGS } from '@/database/defaults'
import type { Settings } from '@/types'

const THEME_KEY = 'feed-hub-theme'

/** Vue 的深层响应式对象不能直接写入 IndexedDB，落库前转为纯数据。 */
function snapshot(value: Settings): Settings {
  return JSON.parse(JSON.stringify(value)) as Settings
}

export const useSettingsStore = defineStore('settings', () => {
  const settings = ref<Settings>({ ...DEFAULT_SETTINGS })
  const ready = ref(false)
  let media: MediaQueryList | null = null

  function applyTheme(): void {
    const dark = settings.value.theme === 'dark'
      || (settings.value.theme === 'system' && !!media?.matches)
    document.documentElement.classList.toggle('dark', dark)
    try {
      localStorage.setItem(THEME_KEY, settings.value.theme)
    } catch {
      // 隐私模式下 localStorage 可能不可用，忽略即可
    }
  }

  async function initialize(): Promise<void> {
    const stored = await db.settings.get('default')
    if (stored) settings.value = { ...DEFAULT_SETTINGS, ...stored, searchHistory: Array.isArray(stored.searchHistory) ? stored.searchHistory : [] }
    else await db.settings.add(snapshot(settings.value))

    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      media = window.matchMedia('(prefers-color-scheme: dark)')
      media.addEventListener('change', applyTheme)
    }
    applyTheme()
    ready.value = true
  }

  async function update(patch: Partial<Omit<Settings, 'id'>>): Promise<void> {
    settings.value = { ...settings.value, ...patch, id: 'default' }
    await db.settings.put(snapshot(settings.value))
    applyTheme()
  }

  async function rememberSearch(query: string): Promise<void> {
    const term = query.trim()
    if (!term) return
    const history = [term, ...settings.value.searchHistory.filter((item) => item !== term)].slice(0, 8)
    await update({ searchHistory: history })
  }

  async function clearSearchHistory(): Promise<void> {
    await update({ searchHistory: [] })
  }

  return { settings, ready, initialize, applyTheme, update, rememberSearch, clearSearchHistory }
})
