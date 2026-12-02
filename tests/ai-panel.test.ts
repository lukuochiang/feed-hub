import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import AiPanel from '@/components/AiPanel.vue'
import type { Article } from '@/types'

const article: Article = {
  id: 'f1::a', feedId: 'f1', guid: 'a', title: '文章', link: 'https://example.com/a',
  description: '', content: '<p>正文内容</p>', author: '', publishedAt: 1, fetchedAt: 1,
  isRead: false, isStarred: false, lastReadAt: null, imageUrl: '', enclosureUrl: '', sourceType: 'rss',
}

describe('AI 助手面板', () => {
  beforeEach(() => setActivePinia(createPinia()))

  it('默认提示启用向导，并提供设置入口', async () => {
    const onOpenSettings = vi.fn()
    const wrapper = mount(AiPanel, {
      props: { article, articles: [article], onOpenSettings },
    })
    expect(wrapper.text()).toContain('前往设置启用')
    const button = wrapper.findAll('button').find((b) => b.text().includes('前往设置启用'))
    await button!.trigger('click')
    expect(onOpenSettings).toHaveBeenCalled()
  })

  it('本地提取正文不依赖 AI 配置', async () => {
    const wrapper = mount(AiPanel, { props: { article, articles: [article] } })
    const tab = wrapper.findAll('button').find((b) => b.text() === '提取正文')
    await tab!.trigger('click')
    expect(wrapper.find('pre').text()).toContain('正文内容')
  })

  it('关闭按钮触发事件', async () => {
    const onClose = vi.fn()
    const wrapper = mount(AiPanel, { props: { article, articles: [article], onClose } })
    await wrapper.find('button[title="关闭"]').trigger('click')
    expect(onClose).toHaveBeenCalled()
  })
})
