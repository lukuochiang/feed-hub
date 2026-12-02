import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { db } from '@/database/db'
import { DEFAULT_CATEGORIES } from '@/database/defaults'
import { createId } from '@/utils/id'
import type { Category } from '@/types'

export const useCategoryStore = defineStore('categories', () => {
  const categories = ref<Category[]>([])

  const byId = computed(() => new Map(categories.value.map((c) => [c.id, c])))

  async function load(): Promise<void> {
    let rows = await db.categories.orderBy('sortOrder').toArray()
    if (rows.length === 0) {
      rows = DEFAULT_CATEGORIES.map((c) => ({ ...c, createdAt: Date.now() }))
      await db.categories.bulkAdd(rows)
    }
    categories.value = rows
  }

  function nameOf(id: string | null): string {
    return id ? byId.value.get(id)?.name || '未分类' : '未分类'
  }

  async function add(name: string): Promise<Category> {
    const clean = name.trim()
    if (!clean) throw new Error('分类名称不能为空')
    const category: Category = {
      id: createId(),
      name: clean,
      sortOrder: categories.value.length + 1,
      createdAt: Date.now(),
    }
    await db.categories.add(category)
    await load()
    return category
  }

  async function rename(id: string, name: string): Promise<void> {
    const clean = name.trim()
    if (!clean) throw new Error('分类名称不能为空')
    await db.categories.update(id, { name: clean })
    await load()
  }

  async function remove(id: string): Promise<void> {
    await db.feeds.where('categoryId').equals(id).modify({ categoryId: null })
    await db.categories.delete(id)
    await load()
  }

  /** 调整分类显示顺序，delta 为 -1 上移 / +1 下移。 */
  async function move(id: string, delta: number): Promise<void> {
    const ids = [...categories.value].sort((a, b) => a.sortOrder - b.sortOrder).map((c) => c.id)
    const from = ids.indexOf(id)
    const to = from + delta
    if (from < 0 || to < 0 || to >= ids.length) return
    ids.splice(to, 0, ids.splice(from, 1)[0])
    await Promise.all(ids.map((categoryId, index) => db.categories.update(categoryId, { sortOrder: index + 1 })))
    await load()
  }

  return { categories, byId, load, nameOf, add, rename, remove, move }
})
