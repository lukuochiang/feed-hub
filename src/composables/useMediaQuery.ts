import { onMounted, onUnmounted, ref } from 'vue'

/** 响应式断点判断；SSR / 测试环境默认返回 false。 */
export function useMediaQuery(query: string) {
  const matches = ref(false)
  let media: MediaQueryList | null = null
  const update = (event: MediaQueryListEvent | MediaQueryList): void => {
    matches.value = event.matches
  }

  onMounted(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    media = window.matchMedia(query)
    update(media)
    media.addEventListener('change', update)
  })

  onUnmounted(() => {
    media?.removeEventListener('change', update)
  })

  return matches
}
