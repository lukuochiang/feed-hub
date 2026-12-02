import { describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import ArticleCard from '@/components/ArticleCard.vue'
import ArticleList from '@/components/ArticleList.vue'
import ArticleReader from '@/components/ArticleReader.vue'
import type { Article, Feed } from '@/types'

const feed: Feed = {
  id: 'f1', title: '测试源', url: 'https://example.com/feed', description: '', siteUrl: 'https://example.com',
  categoryId: null, sortOrder: 1, lastFetchedAt: null, createdAt: 0, updatedAt: 0, lastError: null, sourceType: 'rss',
}

const article: Article = {
  id: 'f1::a', feedId: 'f1', guid: 'a', title: '文章标题', link: 'https://example.com/a',
  description: '<p>摘要</p>', content: '<p>正文<script>alert(1)</script></p>', author: '作者',
  publishedAt: Date.parse('2026-12-01T10:00:00Z'), fetchedAt: Date.now(), isRead: false,
  isStarred: false, lastReadAt: null, imageUrl: '', enclosureUrl: '', sourceType: 'rss',
}

describe('响应式 UI 组件', () => {
  it('文章卡片展示标题并触发阅读与收藏事件', async () => {
    const onOpen = vi.fn()
    const onToggleStar = vi.fn()
    const wrapper = mount(ArticleCard, { props: { article, feed, onOpen, onToggleStar } })
    expect(wrapper.text()).toContain('文章标题')
    expect(wrapper.text()).toContain('测试源')
    await wrapper.trigger('click')
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: article.id }))
    await wrapper.find('button[title="收藏"]').trigger('click')
    expect(onToggleStar).toHaveBeenCalledWith(article.id)
  })

  it('移动端列表提供抽屉入口，桌面端隐藏', () => {
    const wrapper = mount(ArticleList, {
      props: {
        articles: [article], feeds: [feed], selectedId: null, title: '全部文章',
        refreshing: false, loading: false, hasFeeds: true, filtered: false,
        searchQuery: '', searchHistory: [], refreshProgress: null,
      },
    })
    const menu = wrapper.find('button[title="打开导航"]')
    expect(menu.classes()).toContain('lg:hidden')
  })

  it('移动端阅读区提供返回按钮，正文中的脚本被清除', () => {
    const wrapper = mount(ArticleReader, {
      props: { article, feed, position: { index: 0, total: 1 }, isMobile: true },
    })
    expect(wrapper.find('button[title="返回列表"]').exists()).toBe(true)
    expect(wrapper.find('.prose-feed').html()).not.toContain('<script')
    expect(wrapper.find('.prose-feed').html()).toContain('正文')
    expect(wrapper.text()).toContain('打开原文')
  })

  it('无选中文章时显示引导空状态', () => {
    const wrapper = mount(ArticleReader, {
      props: { article: null, position: { index: -1, total: 0 }, isMobile: false },
    })
    expect(wrapper.text()).toContain('选择一篇文章开始阅读')
  })
})
