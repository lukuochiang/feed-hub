import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import SettingsModal from '@/components/SettingsModal.vue'

function tab(label: string): HTMLButtonElement {
  const found = Array.from(document.querySelectorAll('[role="tab"]'))
    .find((node) => node.textContent?.trim() === label)
  if (!found) throw new Error(`未找到页签：${label}`)
  return found as HTMLButtonElement
}

describe('设置页签', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    document.body.innerHTML = ''
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('默认展示常规设置', () => {
    mount(SettingsModal)
    expect(document.body.textContent).toContain('外观主题')
    expect(document.body.textContent).toContain('自动刷新间隔')
    expect(document.body.textContent).not.toContain('AI 服务地址')
  })

  it('切换到订阅与分类页签', async () => {
    mount(SettingsModal)
    tab('订阅与分类').click()
    await Promise.resolve()
    expect(document.body.textContent).toContain('订阅排序')
    expect(document.body.textContent).toContain('订阅分类')
    expect(document.body.textContent).not.toContain('外观主题')
  })

  it('切换到 AI 与数据页签', async () => {
    mount(SettingsModal)
    tab('AI 助手').click()
    await Promise.resolve()
    expect(document.querySelector('input[aria-label="AI 服务地址"]')).not.toBeNull()
    expect(document.querySelector('input[aria-label="AI API 密钥"]')).not.toBeNull()
    expect(document.body.textContent).not.toContain('文章缓存上限')

    tab('数据').click()
    await Promise.resolve()
    expect(document.body.textContent).toContain('文章缓存上限')
    expect(document.body.textContent).toContain('清理文章缓存')
    expect(document.body.textContent).not.toContain('AI 服务地址')
  })

  it('页签 aria-selected 状态正确', async () => {
    mount(SettingsModal)
    expect(tab('常规').getAttribute('aria-selected')).toBe('true')
    tab('AI 助手').click()
    await Promise.resolve()
    expect(tab('常规').getAttribute('aria-selected')).toBe('false')
    expect(tab('AI 助手').getAttribute('aria-selected')).toBe('true')
  })
})
