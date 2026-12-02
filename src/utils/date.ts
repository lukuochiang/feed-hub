const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** 兼容 RSS pubDate / ISO 8601 / Atom 各种常见日期格式；失败返回 null。 */
export function parseDate(input: unknown): number | null {
  if (typeof input === 'number' && Number.isFinite(input)) return input > 1e12 ? input : input * 1000
  if (typeof input !== 'string') return null
  const raw = input.trim()
  if (!raw) return null
  const numeric = Number(raw)
  if (Number.isFinite(numeric) && numeric > 0) {
    return numeric > 1e12 ? numeric : numeric * 1000
  }
  const parsed = Date.parse(raw)
  return Number.isFinite(parsed) ? parsed : null
}

export function formatRelativeTime(ts: number | null | undefined, now = Date.now()): string {
  if (!ts) return '时间未知'
  const diff = Math.max(0, now - ts)
  if (diff < MINUTE) return '刚刚'
  if (diff < HOUR) return `${Math.floor(diff / MINUTE)} 分钟前`
  if (diff < DAY) return `${Math.floor(diff / HOUR)} 小时前`
  if (diff < 7 * DAY) return `${Math.floor(diff / DAY)} 天前`
  return new Date(ts).toLocaleDateString('zh-CN', { year: 'numeric', month: 'short', day: 'numeric' })
}

export function formatDateTime(ts: number | null | undefined): string {
  if (!ts) return '时间未知'
  return new Date(ts).toLocaleString('zh-CN', {
    year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  })
}

/** 无发布时间时的备用排序值：使用抓取时间，保证新文章排前面。 */
export function sortValue(ts: number | null | undefined, fetchedAt: number): number {
  return ts ?? fetchedAt
}
