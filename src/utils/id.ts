export function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

/** 稳定的文章主键：同一订阅源重复刷新不会插入重复文章。 */
export function articleId(feedId: string, guid: string): string {
  return `${feedId}::${guid}`
}
