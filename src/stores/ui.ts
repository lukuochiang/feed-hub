import { defineStore } from 'pinia'
import { ref } from 'vue'
import { createId } from '@/utils/id'

export type ModalName = 'add-feed' | 'import-opml' | 'settings' | 'edit-feed' | 'discover' | null

export interface Toast {
  id: string
  message: string
  type: 'info' | 'success' | 'error'
}

export const useUiStore = defineStore('ui', () => {
  const sidebarOpen = ref(false)
  const readerOpen = ref(false)
  const aiOpen = ref(false)
  const activeModal = ref<ModalName>(null)
  const modalFeedId = ref<string | null>(null)
  const toasts = ref<Toast[]>([])
  const refreshProgress = ref<{ done: number; total: number; failed: number; title: string } | null>(null)

  function openModal(name: Exclude<ModalName, null>, feedId: string | null = null): void {
    activeModal.value = name
    modalFeedId.value = feedId
    sidebarOpen.value = false
  }

  function closeModal(): void {
    activeModal.value = null
    modalFeedId.value = null
  }

  function toast(message: string, type: Toast['type'] = 'info'): void {
    const item: Toast = { id: createId(), message, type }
    toasts.value.push(item)
    setTimeout(() => {
      toasts.value = toasts.value.filter((t) => t.id !== item.id)
    }, 4000)
  }

  return { sidebarOpen, readerOpen, aiOpen, activeModal, modalFeedId, toasts, refreshProgress, openModal, closeModal, toast }
})
