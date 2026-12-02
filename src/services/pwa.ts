/** 仅在生产环境注册 Service Worker，避免开发时缓存干扰热更新。 */
export function registerServiceWorker(force = false): void {
  if (!force && !import.meta.env.PROD) return
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return
  const register = (): void => {
    void navigator.serviceWorker.register('/sw.js').catch(() => {
      // 注册失败不影响正常使用（例如非 HTTPS 预览环境）
    })
  }
  if (document.readyState === 'complete') register()
  else window.addEventListener('load', register, { once: true })
}
