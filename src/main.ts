import { createApp } from 'vue'
import { createPinia } from 'pinia'
import App from './App.vue'
import router from './router'
import { useSettingsStore } from './stores/settings'
import { registerServiceWorker } from './services/pwa'
import './assets/main.css'

const app = createApp(App)
const pinia = createPinia()

app.use(pinia)
app.use(router)

void useSettingsStore(pinia).initialize()
app.mount('#app')
registerServiceWorker()
