import { beforeEach, describe, expect, it, vi } from 'vitest'
import { flushPromises, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, createRouter } from 'vue-router'
import SidebarNav from '@/components/SidebarNav.vue'
import { db } from '@/database/db'
import { useFeedStore } from '@/stores/feeds'
import { useCategoryStore } from '@/stores/categories'
import { useUiStore } from '@/stores/ui'
import type { Feed } from '@/types'

const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    { path: '/', component: { template: '<div />' } },
    { path: '/settings', component: { template: '<div />' } },
    { path: '/feed/:id', component: { template: '<div />' } },
    { path: '/category/:id', component: { template: '<div />' } },
  ],
})

function feed(id: string, title: string, order: number): Feed {
  const now = Date.now()
  return {
    id, title, url: `https://${id}.example/feed`, description: '', siteUrl: 'https://example.com',
    categoryId: 'tech', sortOrder: order, lastFetchedAt: now, createdAt: now, updatedAt: now,
    lastError: null, sourceType: 'rss',
  }
}

async function mountSidebar() {
  const feedStore = useFeedStore()
  await feedStore.load()
  await router.push('/')
  await router.isReady()
  return mount(SidebarNav, { global: { plugins: [router] } })
}

describe('侧栏订阅管理', () => {
  beforeEach(async () => {
    setActivePinia(createPinia())
    await db.delete()
    await db.open()
    await useCategoryStore().load()
    await db.feeds.bulkAdd([feed('a', '测试源 A', 1), feed('b', '测试源 B', 2)])
  })

  it('可按标题筛选订阅', async () => {
    const wrapper = await mountSidebar()
    const input = wrapper.find('input[aria-label="筛选订阅"]')
    await input.setValue('B')
    expect(wrapper.text()).toContain('测试源 B')
    expect(wrapper.text()).not.toContain('测试源 A')
  })

  it('可折叠和展开分类分组', async () => {
    const wrapper = await mountSidebar()
    expect(wrapper.text()).toContain('测试源 A')
    await wrapper.find('button[title="折叠分组"]').trigger('click')
    expect(wrapper.text()).not.toContain('测试源 A')
    await wrapper.find('button[title="展开分组"]').trigger('click')
    expect(wrapper.text()).toContain('测试源 A')
  })

  it('批量模式可多选移动分类', async () => {
    const wrapper = await mountSidebar()
    await wrapper.find('button[title="批量管理订阅"]').trigger('click')
    const checkboxes = wrapper.findAll('input[type="checkbox"]')
    expect(checkboxes).toHaveLength(2)
    await checkboxes[0].setValue(true)
    await wrapper.find('select[aria-label="批量移动到的分类"]').setValue('dev')
    const move = wrapper.findAll('button').find((b) => b.text() === '移动')
    await move!.trigger('click')
    expect((await db.feeds.get('a'))?.categoryId).toBe('dev')
    expect(wrapper.text()).toContain('已选 0 / 2')
  })

  it('设置弹框关闭后可再次点击打开', async () => {
    const wrapper = await mountSidebar()
    const ui = useUiStore()
    const clickSettings = async (): Promise<void> => {
      await wrapper.findAll('button').find((button) => button.text().trim() === '设置')!.trigger('click')
      await flushPromises()
    }

    await clickSettings()
    expect(ui.activeModal).toBe('settings')

    ui.closeModal()
    expect(ui.activeModal).toBeNull()

    await clickSettings()
    expect(ui.activeModal).toBe('settings')
  })

  it('批量删除会二次确认并清理订阅', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    const wrapper = await mountSidebar()
    await wrapper.find('button[title="批量管理订阅"]').trigger('click')
    await wrapper.find('input[aria-label="选择 测试源 A"]').setValue(true)
    const buttons = wrapper.findAll('button')
    const remove = buttons.find((b) => b.classes().includes('text-red-500') && b.find('svg').exists())
    await remove!.trigger('click')
    expect(confirm).toHaveBeenCalled()
    expect(await db.feeds.count()).toBe(1)
    confirm.mockRestore()
  })
})
