export type ThemeMode = 'light' | 'dark' | 'system'
export type ViewMode = 'all' | 'unread' | 'read' | 'starred' | 'recent'
export type FeedSortOrder = 'manual' | 'name' | 'unread'
export type FeedFormat = 'rss2' | 'rss1' | 'atom' | 'json' | 'unknown'
/** 统一来源类型：新增信息源只需映射到此枚举与 NormalizedArticle。 */
export type SourceType = 'rss' | 'json' | 'github' | 'youtube'

export interface Category {
  id: string
  name: string
  sortOrder: number
  createdAt: number
}

/** 订阅源。所有用户数据只存于浏览器 IndexedDB。 */
export interface Feed {
  id: string
  title: string
  url: string
  description: string
  siteUrl: string
  categoryId: string | null
  sortOrder: number
  lastFetchedAt: number | null
  createdAt: number
  updatedAt: number
  lastError: string | null
  sourceType: SourceType
}

/** 文章统一数据模型。新增信息源（JSON Feed / GitHub / YouTube）只需映射到此结构。 */
export interface Article {
  id: string
  feedId: string
  guid: string
  title: string
  link: string
  description: string
  content: string
  author: string
  publishedAt: number | null
  fetchedAt: number
  isRead: boolean
  isStarred: boolean
  lastReadAt: number | null
  imageUrl: string
  enclosureUrl: string
  sourceType: SourceType
}

export interface Settings {
  id: 'default'
  theme: ThemeMode
  defaultView: ViewMode
  refreshInterval: number
  articleSortOrder: 'newest' | 'oldest'
  feedSortOrder: FeedSortOrder
  cacheLimit: number
  /** 排除关键词（逗号分隔），命中标题或摘要的文章不进入信息流。 */
  excludeKeywords: string
  searchHistory: string[]
  /** AI 功能默认关闭；密钥与端点只保存在本地 IndexedDB。 */
  aiEnabled: boolean
  aiEndpoint: string
  aiModel: string
  aiApiKey: string
  aiLanguage: string
}

export interface AiCacheEntry {
  id: string
  articleId: string
  kind: string
  value: string
  createdAt: number
}

export interface FeedCandidate {
  url: string
  title: string
  type: string
}

/** Worker 返回的规范化订阅信息。 */
export interface NormalizedFeedInfo {
  title: string
  description: string
  siteUrl: string
}

/** Worker 返回的规范化文章条目。 */
export interface NormalizedArticle {
  guid: string
  title: string
  link: string
  description: string
  content: string
  author: string
  publishedAt: number | null
  imageUrl: string
  enclosureUrl: string
}

export interface FetchFeedResult {
  feed: NormalizedFeedInfo
  items: NormalizedArticle[]
  format: FeedFormat
  sourceType: SourceType
  fetchedAt: number
}

export interface OpmlFeed {
  title: string
  xmlUrl: string
  htmlUrl: string
  category: string
}

export interface ImportPreview {
  feeds: OpmlFeed[]
  duplicateUrls: string[]
  invalid: string[]
}

export interface RouteFilter {
  view: ViewMode
  feedId: string | null
  categoryId: string | null
}
