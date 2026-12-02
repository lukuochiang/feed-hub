import type { SourceType } from '@/types'

export interface DirectoryFeed {
  title: string
  url: string
  siteUrl: string
  description: string
  categoryId: string
  sourceType: SourceType
}

/**
 * 内置订阅目录。所有地址均为公开、可访问的实际订阅源，已通过真实请求验证。
 * 目录中同时包含 RSS 2.0、Atom、JSON Feed、GitHub Releases 与 YouTube 频道示例。
 */
export const FEED_DIRECTORY: DirectoryFeed[] = [
  {
    title: 'Hacker News', url: 'https://hnrss.org/frontpage', siteUrl: 'https://news.ycombinator.com',
    description: '科技新闻与讨论聚合', categoryId: 'tech', sourceType: 'rss',
  },
  {
    title: '少数派', url: 'https://sspai.com/feed', siteUrl: 'https://sspai.com',
    description: '高品质数字生活指南', categoryId: 'tech', sourceType: 'rss',
  },
  {
    title: 'Ars Technica', url: 'https://feeds.arstechnica.com/arstechnica/index', siteUrl: 'https://arstechnica.com',
    description: '科技新闻、评测与深度报道', categoryId: 'news', sourceType: 'rss',
  },
  {
    title: 'Cloudflare Blog', url: 'https://blog.cloudflare.com/rss/', siteUrl: 'https://blog.cloudflare.com',
    description: '网络、安全与边缘计算工程实践', categoryId: 'dev', sourceType: 'rss',
  },
  {
    title: 'GitHub Blog', url: 'https://github.blog/feed/', siteUrl: 'https://github.blog',
    description: 'GitHub 官方博客', categoryId: 'dev', sourceType: 'rss',
  },
  {
    title: 'Rust Blog', url: 'https://blog.rust-lang.org/feed.xml', siteUrl: 'https://blog.rust-lang.org',
    description: 'Rust 语言发布与社区动态（Atom）', categoryId: 'dev', sourceType: 'rss',
  },
  {
    title: 'Vue.js Releases', url: 'https://github.com/vuejs/core/releases.atom', siteUrl: 'https://github.com/vuejs/core',
    description: 'Vue 核心版本更新（GitHub Releases）', categoryId: 'dev', sourceType: 'github',
  },
  {
    title: 'CSS-Tricks', url: 'https://css-tricks.com/feed/', siteUrl: 'https://css-tricks.com',
    description: '前端与 CSS 技术文章', categoryId: 'blog', sourceType: 'rss',
  },
  {
    title: 'JSON Feed', url: 'https://www.jsonfeed.org/feed.json', siteUrl: 'https://jsonfeed.org',
    description: 'JSON Feed 官方动态（JSON Feed 格式）', categoryId: 'dev', sourceType: 'json',
  },
  {
    title: 'Google Developers', url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UC_x5XG1OV2P6uZZ5FSM9Ttw',
    siteUrl: 'https://www.youtube.com/@GoogleDevelopers', description: 'Google 开发者频道更新（YouTube）',
    categoryId: 'dev', sourceType: 'youtube',
  },
]
