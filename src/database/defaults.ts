import type { Category, Settings } from '@/types'

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'tech', name: '科技', sortOrder: 1, createdAt: 0 },
  { id: 'news', name: '新闻', sortOrder: 2, createdAt: 0 },
  { id: 'dev', name: '开发', sortOrder: 3, createdAt: 0 },
  { id: 'blog', name: '博客', sortOrder: 4, createdAt: 0 },
  { id: 'other', name: '其他', sortOrder: 5, createdAt: 0 },
]

export const DEFAULT_SETTINGS: Settings = {
  id: 'default',
  theme: 'light',
  defaultView: 'all',
  refreshInterval: 0,
  articleSortOrder: 'newest',
  feedSortOrder: 'manual',
  cacheLimit: 500,
  excludeKeywords: '',
  searchHistory: [],
  aiEnabled: false,
  aiEndpoint: '',
  aiModel: 'gpt-4o-mini',
  aiApiKey: '',
  aiLanguage: '中文',
}

export const SAMPLE_FEEDS = [
  { title: 'Hacker News', url: 'https://hnrss.org/frontpage', categoryId: 'tech' },
  { title: 'GitHub Blog', url: 'https://github.blog/feed/', categoryId: 'dev' },
  { title: 'Rust Blog', url: 'https://blog.rust-lang.org/feed.xml', categoryId: 'dev' },
  { title: '少数派', url: 'https://sspai.com/feed', categoryId: 'tech' },
]
