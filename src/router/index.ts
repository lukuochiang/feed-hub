import { createRouter, createWebHistory } from 'vue-router'
import HomeView from '@/views/HomeView.vue'
import FeedsView from '@/views/FeedsView.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', name: 'all', component: HomeView, meta: { view: 'all' } },
    { path: '/feeds', name: 'feeds', component: FeedsView },
    { path: '/favorites', name: 'favorites', component: HomeView, meta: { view: 'starred' } },
    { path: '/settings', name: 'settings', component: HomeView, meta: { view: 'all', openSettings: true } },
    { path: '/unread', name: 'unread', component: HomeView, meta: { view: 'unread' } },
    { path: '/read', name: 'read', component: HomeView, meta: { view: 'read' } },
    { path: '/recent', name: 'recent', component: HomeView, meta: { view: 'recent' } },
    { path: '/starred', redirect: '/favorites' },
    { path: '/feed/:id', name: 'feed', component: HomeView, meta: { view: 'feed' } },
    { path: '/category/:id', name: 'category', component: HomeView, meta: { view: 'category' } },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
  scrollBehavior: () => ({ top: 0 }),
})

export default router
